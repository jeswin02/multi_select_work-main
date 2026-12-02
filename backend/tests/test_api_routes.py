from fastapi.testclient import TestClient


def test_openapi_contains_all_required_endpoints(client: TestClient) -> None:
    schema = client.get("/openapi.json").json()
    paths = schema["paths"]
    expected = {
        "/api/health": {"get"},
        "/api/meta": {"get"},
        "/api/fields": {"get", "post"},
        "/api/fields/{field_id}": {"delete"},
        "/api/rules": {"get", "post"},
        "/api/rules/{rule_id}": {"delete"},
        "/api/validate": {"post"},
        "/api/submissions": {"get", "post"},
        "/api/submissions/{id}/approve": {"post"},
        "/api/submissions/{id}/reject": {"post"},
        "/api/approval-policies": {"get", "post"},
        "/api/approval-policies/{id}": {"delete"},
        "/api/approvers": {"get", "put"},
        "/api/ai/status": {"get"},
        "/api/ai/test": {"post"},
        "/api/ai/draft-rule": {"post"},
    }
    for route, methods in expected.items():
        assert route in paths, f"Missing route {route}"
        assert methods.issubset(set(paths[route].keys())), f"Missing methods for {route}"


def test_health_and_meta_endpoints(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    meta = client.get("/api/meta")
    assert meta.status_code == 200
    body = meta.json()
    assert "customer_type" in body["fields"]
    assert body["form_types"] == ["Customer Master Data"]
    assert "length_lte" in body["field_operators"]
    assert len(body["demo_users"]) == 5


def test_dynamic_field_lifecycle_and_active_rule_guard(client: TestClient) -> None:
    created = client.post(
        "/api/fields",
        json={
            "field_id": "customer_reference",
            "label": "Customer Reference",
            "data_type": "string",
            "description": "Reference ID",
            "allowed_operators": ["eq", "not_empty", "length_lte"],
            "is_required": False,
        },
    )
    assert created.status_code == 200
    assert created.json()["field_id"] == "customer_reference"

    # Built-in field cannot be deactivated
    builtin_delete = client.delete("/api/fields/customer_type")
    assert builtin_delete.status_code == 400

    # Create rule referencing custom field
    rule = client.post(
        "/api/rules",
        json={
            "target_field": "customer_reference",
            "name": "Reference length max",
            "form_types": ["Customer Master Data"],
            "logic": {
                "applicability": None,
                "expectation": {"field": "customer_reference", "op": "length_lte", "value": 10},
            },
            "message": "Reference too long",
            "action": "REJECT",
            "priority": "HIGH",
        },
    )
    assert rule.status_code == 200
    rule_data = rule.json()
    assert rule_data["version"] == 1
    assert rule_data["priority"] == 10

    # Deactivating field blocked while rule is active
    blocked = client.delete("/api/fields/customer_reference")
    assert blocked.status_code == 400

    # Disable rule -> version increments -> field can now be deactivated
    disabled = client.delete(f"/api/rules/{rule_data['id']}")
    assert disabled.status_code == 200
    rules_list = client.get("/api/rules").json()
    assert rules_list[0]["enabled"] is False
    assert rules_list[0]["version"] == 2

    deactivated = client.delete("/api/fields/customer_reference")
    assert deactivated.status_code == 200
    assert deactivated.json() == {"ok": True}


def test_validation_submission_routing_and_approval_flow(client: TestClient) -> None:
    # Create blocking rule and review rule
    r1 = client.post(
        "/api/rules",
        json={
            "target_field": "sales_organization",
            "name": "Z001 3PL Sales Org",
            "form_types": ["Customer Master Data"],
            "logic": {
                "applicability": {
                    "all": [
                        {"field": "customer_type", "op": "eq", "value": "Z001"},
                        {"field": "business_model", "op": "eq", "value": "5252 3PL"},
                    ]
                },
                "expectation": {
                    "field": "sales_organization",
                    "op": "regex",
                    "value": "^2[0-9]{3}$",
                },
            },
            "message": "Sales Org must be 2xxx",
            "action": "REJECT",
            "priority": 10,
        },
    )
    assert r1.status_code == 200

    # Create conditional approval policy
    pol = client.post(
        "/api/approval-policies",
        json={
            "name": "Z001 Policy",
            "form_type": "Customer Master Data",
            "priority": 10,
            "match_mode": "ALL",
            "conditions": [{"field": "customer_type", "op": "eq", "value": "Z001"}],
            "approvers": ["james.wilson"],
        },
    )
    assert pol.status_code == 200
    policy_id = pol.json()["id"]

    # Invalid submission fails validation
    bad_submit = client.post(
        "/api/submissions",
        json={
            "form_type": "Customer Master Data",
            "customer_type": "Z001",
            "business_model": "5252 3PL",
            "company_code": "5252",
            "sales_organization": "1000",
        },
    )
    assert bad_submit.status_code == 200
    assert bad_submit.json()["accepted"] is False
    assert bad_submit.json()["validation"]["valid"] is False

    # Valid submission routes to james.wilson via conditional policy
    good_submit = client.post(
        "/api/submissions",
        json={
            "form_type": "Customer Master Data",
            "customer_type": "Z001",
            "business_model": "5252 3PL",
            "company_code": "5252",
            "sales_organization": "2000",
        },
    )
    assert good_submit.status_code == 200
    sub_body = good_submit.json()
    assert sub_body["accepted"] is True
    assert sub_body["assigned_approvers"] == ["james.wilson"]
    assert sub_body["approval_routing"]["policy_id"] == policy_id
    sid = sub_body["submission_id"]

    # Wrong approver gets 403
    wrong = client.post(
        f"/api/submissions/{sid}/approve",
        json={"approver": "sarah.lee", "comments": "Nope"},
    )
    assert wrong.status_code == 403

    # Assigned approver can approve
    approved = client.post(
        f"/api/submissions/{sid}/approve",
        json={"approver": "james.wilson", "comments": "Looks good"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "Approved"
    assert approved.json()["comments"] == "Looks good"

    # Delete policy and test fallback approvers
    deleted_pol = client.delete(f"/api/approval-policies/{policy_id}")
    assert deleted_pol.status_code == 200

    updated_fallback = client.put(
        "/api/approvers",
        json={"form_type": "Customer Master Data", "approvers": ["priya.shah"]},
    )
    assert updated_fallback.status_code == 200
    assert client.get("/api/approvers").json()["Customer Master Data"] == ["priya.shah"]

    fallback_submit = client.post(
        "/api/submissions",
        json={
            "form_type": "Customer Master Data",
            "customer_type": "Z001",
            "business_model": "5252 3PL",
            "company_code": "5252",
            "sales_organization": "2100",
        },
    )
    assert fallback_submit.status_code == 200
    assert fallback_submit.json()["assigned_approvers"] == ["priya.shah"]
    assert fallback_submit.json()["approval_routing"]["fallback"] is True


def test_ai_status_and_unconfigured_test_endpoint(
    client: TestClient,
    monkeypatch,
) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "")
    status_res = client.get("/api/ai/status")
    assert status_res.status_code == 200
    assert status_res.json()["configured"] is False

    test_res = client.post("/api/ai/test")
    assert test_res.status_code == 503
