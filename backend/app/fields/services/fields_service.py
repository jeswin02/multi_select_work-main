import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.common.services.rule_engine import has_field_in_tree
from app.common.utils.constants import BASE_FIELDS, FIELD_OPERATORS, RESERVED_FIELD_IDS
from app.fields.models.field_metadata import FieldMetadata
from app.fields.repositories.fields_repository import FieldsRepository
from app.fields.schemas.field_schema import FieldMetadataIn
from app.rules.repositories.rules_repository import RulesRepository


def serialize_field(
    record: FieldMetadata,
    template_codes: list[str] | None = None,
) -> dict[str, Any]:
    """Convert a FieldMetadata ORM instance into the metadata dict shape."""
    return {
        "label": record.label,
        "type": record.data_type,
        "description": record.description or "",
        "default_value": record.default_value,
        "allowed_values": list(record.allowed_values or []),
        "allowed_operators": list(record.allowed_operators or []),
        "is_required": bool(record.is_required),
        "template_codes": list(template_codes or []),
    }


class FieldsService:
    """Business logic for managing dynamic field metadata."""

    def __init__(self, db: Session) -> None:
        self.repo = FieldsRepository(db)
        self.rules_repo = RulesRepository(db)

    def get_active_fields_map(self) -> dict[str, dict[str, Any]]:
        """Return active fields keyed by field_id, enriched with template mappings."""
        records = self.repo.list_active()
        mappings = self.repo.get_field_template_mappings()
        return {
            record.field_id: serialize_field(record, mappings.get(record.field_id))
            for record in records
        }

    def list_fields(self) -> list[dict[str, Any]]:
        """Return active fields as a list of field objects."""
        fields_map = self.get_active_fields_map()
        return [{"field_id": fid, **meta} for fid, meta in fields_map.items()]

    def save_field(self, field: FieldMetadataIn) -> dict[str, Any]:
        """Validate and upsert a field metadata configuration."""
        fid = field.field_id.strip().lower()
        if not re.fullmatch(r"[a-z][a-z0-9_]{1,49}", fid):
            raise HTTPException(
                400,
                "Field ID must start with a letter and contain only "
                "lowercase letters, numbers and underscores.",
            )
        if fid in RESERVED_FIELD_IDS:
            raise HTTPException(400, "This field ID is reserved.")
        if field.data_type not in ("string", "number", "integer", "boolean", "date"):
            raise HTTPException(400, "Unsupported field data type.")
        if not field.label.strip():
            raise HTTPException(400, "Field label is required.")

        default_ops = (
            ["eq", "neq", "empty", "not_empty"]
            if field.data_type in ("string", "boolean", "date")
            else ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "not_empty"]
        )
        ops = field.allowed_operators or default_ops
        if any(op not in FIELD_OPERATORS for op in ops):
            raise HTTPException(400, "One or more allowed operators are invalid.")
        if field.data_type in ("number", "integer") and any(
            op.startswith("length_") or op in ("contains", "regex") for op in ops
        ):
            raise HTTPException(400, "Text operators cannot be assigned to numeric fields.")
        if field.data_type != "string" and any(
            op.startswith("length_") or op in ("contains", "regex") for op in ops
        ):
            raise HTTPException(400, "Text operators can only be assigned to string fields.")

        default_value: Any = field.default_value
        allowed_values: list[Any] = list(field.allowed_values)
        if field.data_type in ("number", "integer"):
            try:
                if default_value is not None:
                    default_value = (
                        int(default_value) if field.data_type == "integer" else float(default_value)
                    )
                allowed_values = [
                    int(v) if field.data_type == "integer" else float(v) for v in allowed_values
                ]
            except (TypeError, ValueError) as exc:
                raise HTTPException(
                    400,
                    f"{field.data_type.title()} fields require numeric "
                    "defaults and allowed values.",
                ) from exc

        if allowed_values and default_value is not None and default_value not in allowed_values:
            raise HTTPException(
                400,
                "Default value must be included in allowed values when a list is configured.",
            )

        saved = self.repo.upsert(
            field_id=fid,
            label=field.label.strip(),
            data_type=field.data_type,
            description=field.description,
            default_value=default_value,
            allowed_values=allowed_values,
            allowed_operators=list(ops),
            is_required=bool(field.is_required),
            is_active=bool(field.is_active),
        )
        mappings = self.repo.get_field_template_mappings()
        return {"field_id": saved.field_id, **serialize_field(saved, mappings.get(saved.field_id))}

    def deactivate_field(self, field_id: str) -> dict[str, bool]:
        """Deactivate a custom field if not built-in or referenced by active rules."""
        if field_id in BASE_FIELDS:
            raise HTTPException(
                400,
                "Built-in fields cannot be removed; you can edit their metadata.",
            )
        active_rules = self.rules_repo.list_enabled()
        for rule in active_rules:
            if rule.target_field == field_id or has_field_in_tree(rule.logic, field_id):
                raise HTTPException(
                    400,
                    f"Cannot deactivate {field_id}; disable or update active rule {rule.id} first.",
                )
        if not self.repo.deactivate(field_id):
            raise HTTPException(404, "Field not found")
        return {"ok": True}
