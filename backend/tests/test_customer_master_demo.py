import pytest
from fastapi import HTTPException

from app.ai.repositories.ai_repository import AIRepository
from app.ai.schemas.ai_schema import AIRequest
from app.ai.services.ai_service import AIService
from app.common.services.rule_engine import (
    compare,
    evaluate_rule,
    policy_matches,
    validate_approval_condition,
    validate_logic,
    validate_submission_payload,
)
from app.common.utils.constants import BASE_FIELDS, REQUIRED_BASE_FIELD_IDS
from tests.conftest import FakeSession


def _base_fields_map() -> dict[str, dict[str, object]]:
    return {
        fid: {**meta, "is_required": fid in REQUIRED_BASE_FIELD_IDS}
        for fid, meta in BASE_FIELDS.items()
    }


def test_company_code_is_not_silently_derived_before_validation() -> None:
    payload = {
        "form_type": "Customer Master Data",
        "customer_type": "Z001",
        "business_model": "5252 MDP",
        "company_code": "7258",
        "sales_organization": "4000",
    }
    validate_submission_payload(payload, _base_fields_map())
    assert payload["company_code"] == "7258"


def test_z002_company_code_is_user_selectable_and_not_cleared() -> None:
    payload = {
        "form_type": "Customer Master Data",
        "customer_type": "Z002",
        "business_model": "5252 3PL",
        "company_code": "5252",
        "sales_organization": "2000",
    }
    validate_submission_payload(payload, _base_fields_map())
    assert payload["company_code"] == "5252"


def test_z003_shipping_condition_is_user_selectable_and_not_cleared() -> None:
    payload = {
        "form_type": "Customer Master Data",
        "customer_type": "Z003",
        "business_model": "7258 Buy Sell",
        "sales_organization": "1000",
        "shipping_condition": "Y1",
    }
    validate_submission_payload(payload, _base_fields_map())
    assert payload["shipping_condition"] == "Y1"


def test_sales_org_prefix_rule() -> None:
    rule = {
        "applicability": {
            "all": [
                {"field": "customer_type", "op": "eq", "value": "Z001"},
                {"field": "business_model", "op": "eq", "value": "5252 3PL"},
            ]
        },
        "expectation": {"field": "sales_organization", "op": "regex", "value": "^2[0-9]{3}$"},
    }
    assert (
        evaluate_rule(
            rule,
            {"customer_type": "Z001", "business_model": "5252 3PL", "sales_organization": "2000"},
        )["status"]
        == "PASS"
    )
    assert (
        evaluate_rule(
            rule,
            {"customer_type": "Z001", "business_model": "5252 3PL", "sales_organization": "1000"},
        )["status"]
        == "FAIL"
    )
    assert (
        evaluate_rule(
            rule,
            {"customer_type": "Z002", "business_model": "5252 3PL", "sales_organization": "2000"},
        )["status"]
        == "NOT_APPLICABLE"
    )


def test_z002_linked_sold_to_required_rule() -> None:
    rule = {
        "applicability": {"field": "customer_type", "op": "eq", "value": "Z002"},
        "expectation": {"field": "linked_sold_to", "op": "not_empty"},
    }
    assert (
        evaluate_rule(rule, {"customer_type": "Z002", "linked_sold_to": "SOLD-100"})["status"]
        == "PASS"
    )
    assert (
        evaluate_rule(rule, {"customer_type": "Z002", "linked_sold_to": ""})["status"] == "FAIL"
    )


def test_conditional_approval_policy_all_and_any_matching() -> None:
    payload = {"customer_type": "Z001", "business_model": "5252 3PL"}
    all_conditions = [
        {"field": "customer_type", "op": "eq", "value": "Z001"},
        {"field": "business_model", "op": "eq", "value": "5252 3PL"},
    ]
    any_conditions = [
        {"field": "customer_type", "op": "eq", "value": "Z002"},
        {"field": "business_model", "op": "eq", "value": "5252 3PL"},
    ]
    assert policy_matches(all_conditions, "ALL", payload)
    assert policy_matches(any_conditions, "ANY", payload)
    assert not policy_matches(
        [
            {"field": "customer_type", "op": "eq", "value": "Z002"},
            {"field": "business_model", "op": "eq", "value": "5252 3PL"},
        ],
        "ALL",
        payload,
    )


def test_in_operator_accepts_multiple_values_and_matches_any_selected_value() -> None:
    rule = {
        "applicability": {"field": "customer_type", "op": "eq", "value": "Z001"},
        "expectation": {
            "field": "business_model",
            "op": "in",
            "value": ["5252 3PL", "5252 MDP", "7258 Buy Sell", "7258 Consignment"],
        },
    }
    assert (
        evaluate_rule(rule, {"customer_type": "Z001", "business_model": "5252 MDP"})["status"]
        == "PASS"
    )
    assert (
        evaluate_rule(rule, {"customer_type": "Z001", "business_model": "7258 Consignment"})[
            "status"
        ]
        == "PASS"
    )
    assert (
        evaluate_rule(rule, {"customer_type": "Z001", "business_model": "INVALID"})["status"]
        == "FAIL"
    )


def test_in_operator_is_case_insensitive_and_keeps_legacy_scalar_compatibility() -> None:
    assert compare("5252 3pl", "in", ["5252 3PL", "5252 MDP"])
    assert compare("5252 3PL", "in", "5252 3PL")
    assert not compare("7258 Buy Sell", "in", "5252 3PL")


def test_not_in_operator_accepts_multiple_values() -> None:
    assert compare("7258 Buy Sell", "not_in", ["5252 3PL", "5252 MDP"])
    assert not compare("5252 MDP", "not_in", ["5252 3PL", "5252 MDP"])


def test_in_operator_rejects_empty_value_array() -> None:
    with pytest.raises(HTTPException) as exc_info:
        validate_logic({"field": "business_model", "op": "in", "value": []}, _base_fields_map())
    assert exc_info.value.status_code == 400
    assert "at least one" in str(exc_info.value.detail)


def test_approval_policy_in_condition_accepts_multiple_values() -> None:
    assert policy_matches(
        [{"field": "business_model", "op": "in", "value": ["5252 3PL", "5252 MDP"]}],
        "ALL",
        {"business_model": "5252 MDP"},
    )
    assert not policy_matches(
        [{"field": "business_model", "op": "in", "value": ["5252 3PL", "5252 MDP"]}],
        "ALL",
        {"business_model": "7258 Buy Sell"},
    )


def test_approval_condition_validator_accepts_array_values() -> None:
    validate_approval_condition(
        {"field": "business_model", "op": "in", "value": ["5252 3PL", "5252 MDP"]},
        _base_fields_map(),
    )


def test_offline_ai_drafter_emits_business_model_array(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setattr(AIRepository, "get_active_fields_map", lambda _self: _base_fields_map())
    service = AIService(FakeSession())  # type: ignore[arg-type]
    request = AIRequest(
        prompt=(
            "If Customer Type is Z001, Business Model must be one of "
            "5252 3PL, 5252 MDP, 7258 Buy Sell, or 7258 Consignment."
        ),
        target_field="business_model",
        form_types=["Customer Master Data"],
    )
    result = service.draft_rule(request)
    assert result["logic"]["expectation"]["op"] == "in"
    assert result["logic"]["expectation"]["value"] == [
        "5252 3PL",
        "5252 MDP",
        "7258 Buy Sell",
        "7258 Consignment",
    ]
