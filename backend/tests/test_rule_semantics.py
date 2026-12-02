from app.common.services.rule_engine import evaluate_rule, normalize_rule_logic


def test_existing_customer_amount_expectation_passes_at_or_below_limit() -> None:
    rule = {
        "applicability": {
            "all": [
                {"field": "form_type", "op": "eq", "value": "Product Exception"},
                {"field": "customer_type", "op": "eq", "value": "Existing"},
            ]
        },
        "expectation": {"field": "requested_amount", "op": "lte", "value": 10000},
    }
    payload = {
        "form_type": "Product Exception",
        "customer_type": "Existing",
        "requested_amount": 10000,
    }
    assert evaluate_rule(rule, payload)["status"] == "PASS"


def test_existing_customer_amount_over_limit_fails() -> None:
    rule = {
        "applicability": {
            "all": [
                {"field": "form_type", "op": "eq", "value": "Product Exception"},
                {"field": "customer_type", "op": "eq", "value": "Existing"},
            ]
        },
        "expectation": {"field": "requested_amount", "op": "lte", "value": 10000},
    }
    payload = {
        "form_type": "Product Exception",
        "customer_type": "Existing",
        "requested_amount": 25000,
    }
    result = evaluate_rule(rule, payload)
    assert result["status"] == "FAIL"
    assert result["passed"] is False


def test_rule_is_not_applicable_to_new_customer() -> None:
    rule = {
        "applicability": {"field": "customer_type", "op": "eq", "value": "Existing"},
        "expectation": {"field": "requested_amount", "op": "lte", "value": 10000},
    }
    payload = {
        "form_type": "Product Exception",
        "customer_type": "New",
        "requested_amount": 25000,
    }
    result = evaluate_rule(rule, payload)
    assert result["status"] == "NOT_APPLICABLE"
    assert result["passed"] is True


def test_legacy_all_rule_splits_scope_and_expectation() -> None:
    legacy = {
        "all": [
            {"field": "form_type", "op": "eq", "value": "Product Exception"},
            {"field": "customer_type", "op": "eq", "value": "Existing"},
            {"field": "requested_amount", "op": "lte", "value": 10000},
        ]
    }
    normalized = normalize_rule_logic(legacy, target_field="requested_amount")
    assert normalized["applicability"] == {"all": legacy["all"][:2]}
    assert normalized["expectation"] == legacy["all"][2]
    assert (
        evaluate_rule(
            legacy,
            {
                "form_type": "Product Exception",
                "customer_type": "Existing",
                "requested_amount": 25000,
            },
        )["status"]
        == "FAIL"
    )
