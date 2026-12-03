import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.common.services.rule_engine import (
    evaluate_rule,
    extract_first_field_in_tree,
    has_field_in_tree,
    normalize_rule_logic,
    validate_logic,
    validate_submission_payload,
)
from app.common.utils.constants import FORM_TYPES
from app.fields.repositories.fields_repository import FieldsRepository
from app.fields.services.fields_service import serialize_field
from app.rules.models.rule import Rule
from app.rules.repositories.rules_repository import RulesRepository
from app.rules.schemas.rule_schema import RuleIn


def serialize_rule(record: Rule) -> dict[str, Any]:
    """Serialize a Rule ORM record into its API dictionary representation."""
    target_field = record.target_field or "requested_amount"
    return {
        "id": record.id,
        "name": record.name,
        "description": record.description or "",
        "form_types": list(record.form_types or []),
        "template_codes": list(getattr(record, "template_codes", None) or []),
        "severity": record.severity,
        "enabled": bool(record.enabled),
        "logic": normalize_rule_logic(record.logic, target_field),
        "message": record.message,
        "action": record.action,
        "priority": record.priority,
        "target_field": target_field,
        "version": record.version,
        "updated_at": record.updated_at.isoformat(),
    }


class RulesService:
    """Business logic for configuring and executing validation rules."""

    def __init__(self, db: Session) -> None:
        self.repo = RulesRepository(db)
        self.fields_repo = FieldsRepository(db)

    def _active_fields_map(self) -> dict[str, dict[str, Any]]:
        return {
            record.field_id: serialize_field(record) for record in self.fields_repo.list_active()
        }

    def list_rules(self) -> list[dict[str, Any]]:
        """Return all rules ordered by priority."""
        return [serialize_rule(rule) for rule in self.repo.list_all()]

    def save_rule(self, rule: RuleIn) -> dict[str, Any]:
        """Validate and persist a rule (creating or incrementing version)."""
        if not rule.name.strip():
            raise HTTPException(400, "Rule name is required.")
        form_types = list(rule.form_types) if rule.form_types else list(FORM_TYPES)
        fields_map = self._active_fields_map()
        if not set(form_types).issubset(set(FORM_TYPES)):
            raise HTTPException(400, "Rule contains an unknown form type.")

        validate_logic(rule.logic, fields_map)
        explicit_target = (rule.target_field or "").strip()
        if explicit_target:
            if explicit_target not in fields_map:
                raise HTTPException(400, "Select a valid target field.")
            if "expectation" in rule.logic and not has_field_in_tree(
                rule.logic["expectation"],
                explicit_target,
            ):
                raise HTTPException(
                    400,
                    "The selected target field must appear in the business expectation, "
                    "not only in applicability.",
                )
            resolved_target = explicit_target
        else:
            inferred = extract_first_field_in_tree(rule.logic.get("expectation"))
            if not inferred or inferred not in fields_map:
                raise HTTPException(400, "Add at least one THEN expectation condition.")
            resolved_target = inferred

        template_codes = sorted({c.strip().upper() for c in rule.template_codes if c and c.strip()})
        message = (
            rule.message.strip()
            or f"Business expectation for '{rule.name.strip()}' was not satisfied."
        )

        rid = rule.id or f"BR-{uuid.uuid4().hex[:6].upper()}"
        saved = self.repo.upsert(
            rule_id=rid,
            name=rule.name.strip(),
            description=rule.description,
            form_types=form_types,
            template_codes=template_codes,
            severity=rule.severity,
            enabled=bool(rule.enabled),
            logic=rule.logic,
            message=message,
            action=rule.action,
            priority=rule.priority,
            target_field=resolved_target,
        )
        return serialize_rule(saved)

    def disable_rule(self, rule_id: str) -> dict[str, bool]:
        """Soft-disable an existing rule."""
        if not self.repo.disable(rule_id):
            raise HTTPException(404, "Rule not found")
        return {"ok": True}

    def applicable_rules(self, form_type: str) -> list[dict[str, Any]]:
        """Return enabled rules applicable to the given form type."""
        return [
            serialize_rule(rule)
            for rule in self.repo.list_enabled()
            if form_type in (rule.form_types or [])
        ]

    def validate_payload(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Validate submission field constraints and evaluate active business rules."""
        fields_map = self._active_fields_map()
        validate_submission_payload(payload, fields_map)
        issues: list[dict[str, Any]] = []
        reviews: list[dict[str, Any]] = []
        executed: list[dict[str, Any]] = []
        for rule in self.applicable_rules(str(payload["form_type"])):
            result = evaluate_rule(rule["logic"], payload)
            executed.append(
                {
                    "rule_id": rule["id"],
                    "rule_name": rule["name"],
                    "version": rule["version"],
                    "status": result["status"],
                    "applicable": result["applicable"],
                    "passed": result["passed"],
                    "expectation_met": result["expectation_met"],
                    "action": rule["action"],
                }
            )
            if result["status"] == "FAIL":
                target = reviews if rule["action"] == "REVIEW" else issues
                target.append(
                    {
                        "rule_id": rule["id"],
                        "rule_name": rule["name"],
                        "message": rule["message"],
                        "severity": rule["severity"],
                        "action": rule["action"],
                        "status": "FAIL",
                    }
                )
        return {
            "valid": len(issues) == 0,
            "requires_review": len(reviews) > 0,
            "errors": issues,
            "reviews": reviews,
            "executed_rules": executed,
        }
