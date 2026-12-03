import re
from typing import Any

from fastapi import HTTPException

from app.common.utils.constants import ALLOWED_OPS, FORM_TYPES


def normalize_priority(value: Any) -> int:
    """Normalize priority from numeric values or HIGH/MEDIUM/LOW labels."""
    if isinstance(value, bool):
        raise ValueError("Priority must be HIGH, MEDIUM, LOW, or an integer.")
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str):
        label = value.strip().upper()
        priority_labels = {"HIGH": 10, "MEDIUM": 50, "LOW": 100}
        if label in priority_labels:
            return priority_labels[label]
        if re.fullmatch(r"-?\d+", label):
            return int(label)
    raise ValueError("Priority must be HIGH, MEDIUM, LOW, or an integer.")


def normalize_rule_logic(logic: Any, target_field: str | None = None) -> dict[str, Any]:
    """Normalize pre-envelope rules for backward compatibility.

    New rules use {applicability, expectation}. For legacy top-level ALL rules,
    form_type/customer_type leaves are treated as scope when other conditions
    remain. Remaining conditions become expectations. Other legacy violation
    trees are wrapped in NOT so their historical pass/fail meaning is preserved.
    """
    if isinstance(logic, dict) and "expectation" in logic:
        return logic
    if isinstance(logic, dict) and isinstance(logic.get("all"), list):
        scope: list[Any] = []
        expectations: list[Any] = []
        for item in logic["all"]:
            if isinstance(item, dict) and (
                item.get("field") == "form_type"
                or (item.get("field") == "customer_type" and target_field != "customer_type")
            ):
                scope.append(item)
            else:
                expectations.append(item)
        if scope and expectations:
            return {
                "applicability": {"all": scope} if len(scope) > 1 else scope[0],
                "expectation": {"all": expectations} if len(expectations) > 1 else expectations[0],
            }
    return {"applicability": None, "expectation": {"not": logic}}


def compare(value: Any, op: str | None, expected: Any = None) -> bool:
    """Evaluate a single field comparison against an operator and expected value."""
    try:
        if op == "not_empty":
            return value is not None and str(value).strip() != ""
        if op == "empty":
            return value is None or str(value).strip() == ""
        if op == "eq":
            return bool(value == expected or str(value).lower() == str(expected).lower())
        if op == "neq":
            return not (value == expected or str(value).lower() == str(expected).lower())
        if op == "gt":
            return float(value) > float(expected)
        if op == "gte":
            return float(value) >= float(expected)
        if op == "lt":
            return float(value) < float(expected)
        if op == "lte":
            return float(value) <= float(expected)
        if op in ("in", "not_in"):
            candidates = expected if isinstance(expected, list | tuple | set) else [expected]
            matched = any(
                value == candidate or str(value).casefold() == str(candidate).casefold()
                for candidate in candidates
            )
            return matched if op == "in" else not matched
        if op == "contains":
            return str(expected).lower() in str(value).lower()
        if op == "regex":
            return re.search(str(expected), str(value or "")) is not None
        if op == "length_gt":
            return len(str(value or "")) > int(expected)
        if op == "length_gte":
            return len(str(value or "")) >= int(expected)
        if op == "length_lt":
            return len(str(value or "")) < int(expected)
        if op == "length_lte":
            return len(str(value or "")) <= int(expected)
    except (TypeError, ValueError):
        return False
    return False


def eval_node(node: dict[str, Any], payload: dict[str, Any]) -> bool:
    """Recursively evaluate an ALL/ANY/NOT/leaf condition tree against payload."""
    if "all" in node:
        return all(eval_node(child, payload) for child in node["all"])
    if "any" in node:
        return any(eval_node(child, payload) for child in node["any"])
    if "not" in node:
        return not eval_node(node["not"], payload)
    field = node.get("field")
    field_key = str(field) if field is not None else ""
    return compare(payload.get(field_key), node.get("op"), node.get("value"))


def validate_logic(
    node: Any,
    fields: dict[str, dict[str, Any]],
    depth: int = 0,
) -> None:
    """Validate either a condition tree or an applicability/expectation envelope."""
    if depth > 8 or not isinstance(node, dict):
        raise HTTPException(
            400,
            "Rule logic must be a valid condition tree (maximum nesting depth is 8).",
        )
    if "expectation" in node:
        if set(node.keys()) - {"applicability", "expectation"}:
            raise HTTPException(
                400,
                "Rule logic envelope may contain only applicability and expectation.",
            )
        expectation = node.get("expectation")
        if not isinstance(expectation, dict):
            raise HTTPException(400, "A rule must contain an expectation condition tree.")
        validate_logic(expectation, fields, depth + 1)
        applicability = node.get("applicability")
        if applicability is not None:
            if not isinstance(applicability, dict):
                raise HTTPException(400, "Applicability must be a condition tree or null.")
            validate_logic(applicability, fields, depth + 1)
        return
    groups = [k for k in ("all", "any") if k in node]
    if groups:
        if len(groups) != 1 or not isinstance(node[groups[0]], list) or not node[groups[0]]:
            raise HTTPException(400, "Each all/any group must contain at least one condition.")
        for child in node[groups[0]]:
            validate_logic(child, fields, depth + 1)
        return
    if "not" in node:
        validate_logic(node["not"], fields, depth + 1)
        return
    field = node.get("field")
    op = node.get("op")
    if field not in fields:
        raise HTTPException(400, f"Unknown field in rule: {field}")
    if op not in ALLOWED_OPS:
        raise HTTPException(400, f"Unsupported rule operator: {op}")
    field_meta = fields[field]
    allowed_ops = field_meta.get("allowed_operators", list(ALLOWED_OPS))
    if op not in allowed_ops:
        raise HTTPException(400, f"Operator {op} is not allowed for field {field}.")
    if op not in ("empty", "not_empty") and "value" not in node:
        raise HTTPException(400, f"Operator {op} requires a comparison value.")
    if op in ("in", "not_in"):
        raw_values = node.get("value")
        values = raw_values if isinstance(raw_values, list) else [raw_values]
        if not values or any(v is None or str(v).strip() == "" for v in values):
            raise HTTPException(400, f"{op} requires at least one non-empty comparison value.")
        configured = field_meta.get("allowed_values") or []
        if configured:
            invalid = [
                v
                for v in values
                if not any(str(v).casefold() == str(x).casefold() for x in configured)
            ]
            if invalid:
                raise HTTPException(
                    400,
                    f"{field} contains unsupported comparison value(s): {invalid}.",
                )
    if op == "regex":
        try:
            re.compile(str(node["value"]))
        except re.error as exc:
            raise HTTPException(400, "regex requires a valid regular expression.") from exc
    if op.startswith("length_"):
        if field_meta["type"] != "string":
            raise HTTPException(400, f"{op} can only be used with text fields.")
        try:
            length_limit = int(node["value"])
        except (TypeError, ValueError) as exc:
            raise HTTPException(400, f"{op} requires an integer character count.") from exc
        if length_limit < 0:
            raise HTTPException(400, "Character count cannot be negative.")
    if field_meta["type"] in ("number", "integer") and op in ("gt", "gte", "lt", "lte"):
        try:
            float(node["value"])
        except (TypeError, ValueError) as exc:
            raise HTTPException(400, f"{field} requires a numeric comparison value.") from exc


def has_field_in_tree(node: Any, field_id: str) -> bool:
    """Return True if field_id appears in a condition tree."""
    if isinstance(node, dict):
        if node.get("field") == field_id:
            return True
        return any(
            has_field_in_tree(v, field_id) for k, v in node.items() if k in ("all", "any", "not")
        )
    if isinstance(node, list):
        return any(has_field_in_tree(item, field_id) for item in node)
    return False


def extract_first_field_in_tree(node: Any) -> str | None:
    """Return the first field_id referenced in a condition tree, or None."""
    if isinstance(node, dict):
        field = node.get("field")
        if isinstance(field, str) and field.strip():
            return field.strip()
        for key in ("all", "any", "not"):
            if key in node:
                found = extract_first_field_in_tree(node[key])
                if found:
                    return found
    elif isinstance(node, list):
        for item in node:
            found = extract_first_field_in_tree(item)
            if found:
                return found
    return None


def extract_expected_field_values(node: Any) -> dict[str, Any]:
    """Extract deterministic field=value assignments from an expectation condition tree."""
    assignments: dict[str, Any] = {}
    if not isinstance(node, dict):
        return assignments
    if "all" in node and isinstance(node["all"], list):
        for child in node["all"]:
            assignments.update(extract_expected_field_values(child))
        return assignments
    if "any" in node and isinstance(node["any"], list) and len(node["any"]) == 1:
        return extract_expected_field_values(node["any"][0])
    field = node.get("field")
    op = node.get("op")
    if isinstance(field, str) and field.strip():
        if op == "eq" and "value" in node:
            assignments[field.strip()] = node["value"]
        elif op == "in" and isinstance(node.get("value"), list) and len(node["value"]) == 1:
            assignments[field.strip()] = node["value"][0]
    return assignments


def evaluate_rule(rule_logic: Any, payload: dict[str, Any]) -> dict[str, Any]:
    """Return a consistent PASS/FAIL/NOT_APPLICABLE result."""
    logic = normalize_rule_logic(rule_logic)
    applicability = logic.get("applicability")
    if applicability is not None and not eval_node(applicability, payload):
        return {
            "status": "NOT_APPLICABLE",
            "applicable": False,
            "passed": True,
            "expectation_met": None,
        }
    expectation_met = eval_node(logic["expectation"], payload)
    return {
        "status": "PASS" if expectation_met else "FAIL",
        "applicable": True,
        "passed": bool(expectation_met),
        "expectation_met": bool(expectation_met),
    }


def validate_submission_payload(
    payload: dict[str, Any],
    fields: dict[str, dict[str, Any]],
) -> None:
    """Validate submission fields against active field metadata without deriving values."""
    if payload.get("form_type") not in FORM_TYPES:
        raise HTTPException(400, "Select a valid form type.")
    for fid, meta in fields.items():
        value = payload.get(fid)
        if meta.get("is_required") and (value is None or str(value).strip() == ""):
            raise HTTPException(400, f"{meta['label']} is required.")
        if (
            value is not None
            and str(value).strip() != ""
            and meta.get("type")
            in (
                "number",
                "integer",
            )
        ):
            try:
                value = int(value) if meta.get("type") == "integer" else float(value)
            except (TypeError, ValueError) as exc:
                raise HTTPException(400, f"{meta['label']} must be numeric.") from exc
            payload[fid] = value
        allowed = meta.get("allowed_values") or []
        if (
            allowed
            and value is not None
            and str(value).strip() != ""
            and str(value) not in {str(x) for x in allowed}
        ):
            raise HTTPException(
                400,
                f"{meta['label']} must be one of: {', '.join(map(str, allowed))}.",
            )


def validate_approval_condition(
    condition: Any,
    fields: dict[str, dict[str, Any]],
) -> None:
    """Validate a single conditional approval routing clause."""
    if not isinstance(condition, dict):
        raise HTTPException(400, "Each approval condition must be an object.")
    field = condition.get("field")
    op = condition.get("op")
    if field not in fields:
        raise HTTPException(400, f"Unknown approval routing field: {field}")
    field_meta = fields[field]
    if op not in ALLOWED_OPS or op not in field_meta.get(
        "allowed_operators",
        list(ALLOWED_OPS),
    ):
        raise HTTPException(400, f"Unsupported approval routing operator {op} for {field}.")
    if op not in ("empty", "not_empty") and "value" not in condition:
        raise HTTPException(400, f"Approval condition {op} requires a value.")
    if op in ("in", "not_in"):
        raw_values = condition.get("value")
        values = raw_values if isinstance(raw_values, list) else [raw_values]
        if not values or any(v is None or str(v).strip() == "" for v in values):
            raise HTTPException(
                400,
                f"Approval condition {op} requires at least one non-empty value.",
            )
        configured = field_meta.get("allowed_values") or []
        if configured and any(
            not any(str(v).casefold() == str(x).casefold() for x in configured) for v in values
        ):
            raise HTTPException(
                400,
                f"Approval condition contains an unsupported value for {field}.",
            )
    if op == "regex":
        try:
            re.compile(str(condition["value"]))
        except re.error as exc:
            raise HTTPException(400, "Approval routing regex is invalid.") from exc


def policy_matches(
    conditions: list[dict[str, Any]],
    match_mode: str,
    payload: dict[str, Any],
) -> bool:
    """Evaluate whether a policy's conditions match a submission payload."""
    if not conditions:
        return False
    results = [eval_node(c, payload) for c in conditions]
    return all(results) if match_mode == "ALL" else any(results)
