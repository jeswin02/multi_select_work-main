import re
import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.common.services.rule_engine import (
    eval_node,
    extract_expected_field_values,
    normalize_rule_logic,
)
from app.common.utils.constants import RESERVED_FIELD_IDS
from app.fields.repositories.fields_repository import FieldsRepository
from app.rules.models.rule import Rule
from app.rules.repositories.rules_repository import RulesRepository
from app.templates.models.excel_template import ExcelTemplate
from app.templates.models.section_field import SectionField
from app.templates.models.section_master import SectionMaster
from app.templates.models.section_table import SectionTable
from app.templates.models.section_table_column import SectionTableColumn
from app.templates.repositories.templates_repository import TemplatesRepository
from app.templates.schemas.template_schema import (
    ExcelTemplateIn,
    SectionFieldIn,
    SectionMasterIn,
    SectionTableColumnIn,
    SectionTableIn,
)
from app.templates.services.excel_generator import build_template_xlsx

VALID_SECTION_TYPES = {"form", "composite", "table"}
VALID_LAYOUT_MODES = {"vertical_kv", "grid", "tabular"}
VALID_TABLE_LAYOUTS = {"columnar", "inline_pairs"}
VALID_DATA_TYPES = {"string", "number", "integer", "boolean", "date"}


def _slug_code(raw: str, label: str = "Identifier") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", raw.strip().lower()).strip("_")
    if not cleaned:
        raise HTTPException(400, f"{label} cannot be empty.")
    return cleaned[:64]


def _serialize_table_column(col: SectionTableColumn) -> dict[str, Any]:
    meta = col.field_metadata
    return {
        "id": col.id,
        "field_id": col.field_id,
        "column_key": col.column_key,
        "header_label": col.header_label,
        "data_type": meta.data_type if meta is not None else col.data_type,
        "default_value": (
            col.default_value
            if col.default_value is not None
            else (meta.default_value if meta is not None else None)
        ),
        "allowed_values": list(
            col.allowed_values or (meta.allowed_values if meta is not None else [])
        ),
        "is_required": bool(col.is_required),
        "is_readonly": bool(col.is_readonly),
        "sort_order": col.sort_order,
        "excel_config": dict(col.excel_config or {}),
    }


def _serialize_table(table: SectionTable) -> dict[str, Any]:
    active_cols = sorted(
        [c for c in table.columns if c.is_active is not False],
        key=lambda c: (c.sort_order, c.id),
    )
    return {
        "id": table.id,
        "code": table.code,
        "title": table.title,
        "row_label": table.row_label,
        "table_layout": table.table_layout,
        "min_rows": table.min_rows,
        "max_rows": table.max_rows,
        "allow_add_rows": bool(table.allow_add_rows),
        "sort_order": table.sort_order,
        "layout_config": dict(table.layout_config or {}),
        "columns": [_serialize_table_column(col) for col in active_cols],
    }


def _serialize_section_field(item: SectionField) -> dict[str, Any]:
    meta = item.field_metadata
    default_val = (
        item.default_value_override
        if item.default_value_override is not None
        else meta.default_value
    )
    required = (
        bool(item.is_required_override)
        if item.is_required_override is not None
        else bool(meta.is_required)
    )
    return {
        "id": item.id,
        "field_id": item.field_id,
        "label": item.label_override or meta.label,
        "label_override": item.label_override,
        "placeholder": item.placeholder,
        "data_type": meta.data_type,
        "default_value": default_val,
        "default_value_override": item.default_value_override,
        "allowed_values": list(meta.allowed_values or []),
        "is_required": required,
        "is_required_override": item.is_required_override,
        "is_readonly": bool(item.is_readonly),
        "is_repeatable": bool(item.is_repeatable),
        "max_occurrences": item.max_occurrences,
        "sort_order": item.sort_order,
        "excel_config": dict(item.excel_config or {}),
    }


def _serialize_section(
    section: SectionMaster,
    children_by_parent: dict[str | None, list[SectionMaster]],
) -> dict[str, Any]:
    active_fields = sorted(
        [f for f in section.fields if f.is_active is not False],
        key=lambda f: (f.sort_order, f.id),
    )
    active_tables = sorted(
        [t for t in section.tables if t.is_active is not False],
        key=lambda t: (t.sort_order, t.id),
    )
    sub_records = sorted(
        [s for s in children_by_parent.get(section.id, []) if s.is_active is not False],
        key=lambda s: (s.sort_order, s.id),
    )
    return {
        "id": section.id,
        "parent_section_id": section.parent_section_id,
        "code": section.code,
        "title": section.title,
        "description": section.description or "",
        "sheet_name": section.sheet_name,
        "section_type": section.section_type,
        "layout_mode": section.layout_mode,
        "sort_order": section.sort_order,
        "is_repeatable": bool(section.is_repeatable),
        "style_config": dict(section.style_config or {}),
        "fields": [_serialize_section_field(f) for f in active_fields],
        "tables": [_serialize_table(t) for t in active_tables],
        "subsections": [_serialize_section(sub, children_by_parent) for sub in sub_records],
    }


def serialize_template(record: ExcelTemplate) -> dict[str, Any]:
    """Serialize an ExcelTemplate ORM record and its full section/table hierarchy."""
    children_by_parent: dict[str | None, list[SectionMaster]] = {}
    for section in record.sections:
        if section.is_active is not False:
            parent_id = section.parent_section_id
            if parent_id is None and section.parent_section is not None:
                parent_id = section.parent_section.id
            children_by_parent.setdefault(parent_id, []).append(section)

    top_sections = sorted(
        children_by_parent.get(None, []),
        key=lambda s: (s.sort_order, s.id),
    )
    return {
        "id": record.id,
        "code": record.code,
        "name": record.name,
        "description": record.description or "",
        "form_type": record.form_type,
        "workbook_config": dict(record.workbook_config or {}),
        "is_active": record.is_active is not False,
        "version": record.version or 1,
        "updated_at": record.updated_at.isoformat(),
        "sections": [_serialize_section(sec, children_by_parent) for sec in top_sections],
    }


class TemplatesService:
    """Business logic for configuring and dynamically generating Excel templates."""

    def __init__(self, db: Session) -> None:
        self.repo = TemplatesRepository(db)
        self.fields_repo = FieldsRepository(db)
        self.rules_repo = RulesRepository(db)

    def list_templates(self) -> list[dict[str, Any]]:
        """List all active Excel templates with their sections, fields, and tables."""
        return [serialize_template(item) for item in self.repo.list_active()]

    def get_template(self, template_ref: str) -> dict[str, Any]:
        """Return a single active Excel template by code or ID."""
        record = self.repo.get_by_code_or_id(template_ref)
        if record is None:
            raise HTTPException(404, f"Excel template '{template_ref}' not found.")
        return serialize_template(record)

    def save_template(self, payload: ExcelTemplateIn) -> dict[str, Any]:
        """Create or update an Excel template master record."""
        code = re.sub(r"[^A-Za-z0-9_-]+", "_", payload.code.strip().upper()).strip("_")
        if not code or not payload.name.strip():
            raise HTTPException(400, "Template code and name are required.")

        existing_by_code = self.repo.get_template_by_code(code)
        tpl_id = payload.id or f"tpl_{code.lower()}"
        if existing_by_code is not None and existing_by_code.id != tpl_id:
            raise HTTPException(400, f"Template code '{code}' already exists.")

        saved = self.repo.upsert_template(
            template_id=tpl_id,
            code=code,
            name=payload.name.strip(),
            description=payload.description.strip(),
            form_type=payload.form_type.strip() or "Customer Master Data",
            workbook_config=dict(payload.workbook_config),
        )
        return serialize_template(saved)

    def save_section(self, template_ref: str, payload: SectionMasterIn) -> dict[str, Any]:
        """Create or update a section or subsection inside a template."""
        template = self.repo.get_by_code_or_id(template_ref)
        if template is None:
            raise HTTPException(404, f"Excel template '{template_ref}' not found.")
        if not payload.title.strip():
            raise HTTPException(400, "Section title is required.")
        if payload.section_type not in VALID_SECTION_TYPES:
            raise HTTPException(400, "Unsupported section_type.")
        if payload.layout_mode not in VALID_LAYOUT_MODES:
            raise HTTPException(400, "Unsupported layout_mode.")

        code = _slug_code(payload.code, "Section code")
        section_id = payload.id or f"sec_{uuid.uuid4().hex[:8]}"

        parent_id = payload.parent_section_id or None
        if parent_id == section_id:
            raise HTTPException(400, "A section cannot be its own parent.")
        if parent_id is not None:
            parent = self.repo.get_section(parent_id)
            if parent is None or parent.template_id != template.id:
                raise HTTPException(400, "Parent section does not belong to this template.")
            # Prevent cycles when updating an existing section
            cursor: SectionMaster | None = parent
            while cursor is not None:
                if cursor.id == section_id:
                    raise HTTPException(400, "Parent section creates a circular hierarchy.")
                cursor = (
                    self.repo.get_section(cursor.parent_section_id)
                    if cursor.parent_section_id
                    else None
                )

        existing_code = self.repo.get_section_by_template_and_code(template.id, code)
        if existing_code is not None and existing_code.id != section_id:
            raise HTTPException(
                400,
                f"Section code '{code}' already exists in template '{template.code}'.",
            )

        self.repo.upsert_section(
            section_id=section_id,
            template_id=template.id,
            parent_section_id=parent_id,
            code=code,
            title=payload.title.strip(),
            description=payload.description.strip(),
            sheet_name=payload.sheet_name.strip() if payload.sheet_name else None,
            section_type=payload.section_type,
            layout_mode=payload.layout_mode,
            sort_order=payload.sort_order,
            is_repeatable=payload.is_repeatable,
            style_config=dict(payload.style_config),
        )
        return self.get_template(template.id)

    def delete_section(self, section_id: str) -> dict[str, Any]:
        """Delete a section and its nested subsections, fields, and tables."""
        if not self.repo.delete_section(section_id):
            raise HTTPException(404, "Section not found.")
        return {"ok": True, "deleted_id": section_id}

    def save_section_field(self, section_id: str, payload: SectionFieldIn) -> dict[str, Any]:
        """Add or update a field inside a section (creating field_metadata if requested)."""
        section = self.repo.get_section(section_id)
        if section is None:
            raise HTTPException(404, "Section not found.")

        fid = payload.field_id.strip().lower()
        if not re.fullmatch(r"[a-z][a-z0-9_]{1,49}", fid):
            raise HTTPException(
                400,
                "Field ID must start with a letter and contain only "
                "lowercase letters, numbers and underscores.",
            )
        if fid in RESERVED_FIELD_IDS:
            raise HTTPException(400, "This field ID is reserved.")

        meta = self.fields_repo.get_by_id(fid)
        if meta is None:
            if not payload.create_field_if_missing:
                raise HTTPException(404, f"Field '{fid}' was not found in field metadata.")
            if payload.data_type not in VALID_DATA_TYPES:
                raise HTTPException(400, "Unsupported field data type.")
            label = (payload.label_override or fid.replace("_", " ").title()).strip()
            default_ops = (
                ["eq", "neq", "empty", "not_empty"]
                if payload.data_type in ("string", "boolean", "date")
                else ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "not_empty"]
            )
            self.fields_repo.upsert(
                field_id=fid,
                label=label,
                data_type=payload.data_type,
                description=f"Dynamic template field for {label}",
                default_value=payload.default_value_override,
                allowed_values=list(payload.allowed_values),
                allowed_operators=default_ops,
                is_required=bool(payload.is_required_override),
                is_active=True,
            )

        sf_id = payload.id or f"sf_{uuid.uuid4().hex[:8]}"
        self.repo.upsert_section_field(
            section_field_id=sf_id,
            section_id=section.id,
            field_id=fid,
            label_override=payload.label_override.strip() if payload.label_override else None,
            placeholder=payload.placeholder.strip() if payload.placeholder else None,
            default_value_override=payload.default_value_override,
            is_required_override=payload.is_required_override,
            is_readonly=payload.is_readonly,
            is_repeatable=payload.is_repeatable,
            max_occurrences=payload.max_occurrences,
            sort_order=payload.sort_order,
            excel_config=dict(payload.excel_config),
        )
        return self.get_template(section.template_id)

    def delete_section_field(self, section_field_id: str) -> dict[str, Any]:
        """Remove a field placement from a section."""
        if not self.repo.delete_section_field(section_field_id):
            raise HTTPException(404, "Section field not found.")
        return {"ok": True, "deleted_id": section_field_id}

    def save_section_table(self, section_id: str, payload: SectionTableIn) -> dict[str, Any]:
        """Create or update a dynamic table inside a section or subsection."""
        section = self.repo.get_section(section_id)
        if section is None:
            raise HTTPException(404, "Section not found.")
        if not payload.title.strip():
            raise HTTPException(400, "Table title is required.")
        if payload.table_layout not in VALID_TABLE_LAYOUTS:
            raise HTTPException(400, "Unsupported table_layout.")
        if payload.min_rows < 1:
            raise HTTPException(400, "min_rows must be at least 1.")
        if payload.max_rows is not None and payload.max_rows < payload.min_rows:
            raise HTTPException(400, "max_rows cannot be less than min_rows.")

        code = _slug_code(payload.code, "Table code")
        table_id = payload.id or f"tbl_{uuid.uuid4().hex[:8]}"
        existing_code = self.repo.get_section_table_by_code(section.id, code)
        if existing_code is not None and existing_code.id != table_id:
            raise HTTPException(400, f"Table code '{code}' already exists in this section.")

        self.repo.upsert_section_table(
            table_id=table_id,
            section_id=section.id,
            code=code,
            title=payload.title.strip(),
            row_label=payload.row_label.strip() if payload.row_label else None,
            table_layout=payload.table_layout,
            min_rows=payload.min_rows,
            max_rows=payload.max_rows,
            allow_add_rows=payload.allow_add_rows,
            sort_order=payload.sort_order,
            layout_config=dict(payload.layout_config),
        )
        return self.get_template(section.template_id)

    def delete_section_table(self, table_id: str) -> dict[str, Any]:
        """Delete a dynamic table and its columns."""
        if not self.repo.delete_section_table(table_id):
            raise HTTPException(404, "Section table not found.")
        return {"ok": True, "deleted_id": table_id}

    def save_table_column(
        self,
        table_id: str,
        payload: SectionTableColumnIn,
    ) -> dict[str, Any]:
        """Create or update a dynamic column inside a SectionTable."""
        table = self.repo.get_section_table(table_id)
        if table is None:
            raise HTTPException(404, "Section table not found.")
        section = self.repo.get_section(table.section_id)
        if section is None:
            raise HTTPException(404, "Parent section not found.")
        if not payload.header_label.strip():
            raise HTTPException(400, "Column header_label is required.")
        if payload.data_type not in VALID_DATA_TYPES:
            raise HTTPException(400, "Unsupported column data_type.")

        field_id = payload.field_id.strip().lower() if payload.field_id else None
        if field_id is not None and self.fields_repo.get_by_id(field_id) is None:
            raise HTTPException(404, f"Linked field '{field_id}' not found in field metadata.")

        col_key = _slug_code(payload.column_key, "Column key")
        col_id = payload.id or f"col_{uuid.uuid4().hex[:8]}"
        existing_key = self.repo.get_table_column_by_key(table.id, col_key)
        if existing_key is not None and existing_key.id != col_id:
            raise HTTPException(400, f"Column key '{col_key}' already exists in this table.")

        self.repo.upsert_table_column(
            column_id=col_id,
            table_id=table.id,
            field_id=field_id,
            column_key=col_key,
            header_label=payload.header_label.strip(),
            data_type=payload.data_type,
            default_value=payload.default_value,
            allowed_values=list(payload.allowed_values),
            is_required=payload.is_required,
            is_readonly=payload.is_readonly,
            sort_order=payload.sort_order,
            excel_config=dict(payload.excel_config),
        )
        return self.get_template(section.template_id)

    def delete_table_column(self, column_id: str) -> dict[str, Any]:
        """Delete a dynamic column from a SectionTable."""
        if not self.repo.delete_table_column(column_id):
            raise HTTPException(404, "Table column not found.")
        return {"ok": True, "deleted_id": column_id}

    def _collect_template_defaults(self, sections: list[dict[str, Any]]) -> dict[str, Any]:
        defaults: dict[str, Any] = {}
        for sec in sections:
            for field in sec.get("fields", []):
                fid = str(field.get("field_id") or "")
                val = field.get("default_value")
                if fid and val is not None and str(val).strip() != "":
                    defaults[fid] = val
            for tbl in sec.get("tables", []):
                for col in tbl.get("columns", []):
                    key = str(col.get("field_id") or col.get("column_key") or "")
                    val = col.get("default_value")
                    if key and val is not None and str(val).strip() != "":
                        defaults[key] = val
            defaults.update(self._collect_template_defaults(sec.get("subsections", [])))
        return defaults

    def _apply_resolved_values(
        self,
        sections: list[dict[str, Any]],
        resolved: dict[str, Any],
    ) -> None:
        for sec in sections:
            for field in sec.get("fields", []):
                fid = str(field.get("field_id") or "")
                if fid in resolved:
                    field["default_value"] = resolved[fid]
            for tbl in sec.get("tables", []):
                for col in tbl.get("columns", []):
                    fid = str(col.get("field_id") or "")
                    col_key = str(col.get("column_key") or "")
                    if fid and fid in resolved:
                        col["default_value"] = resolved[fid]
                    elif col_key and col_key in resolved:
                        col["default_value"] = resolved[col_key]
            self._apply_resolved_values(sec.get("subsections", []), resolved)

    def _load_enabled_rules(self) -> list[Rule]:
        try:
            return self.rules_repo.list_enabled()
        except AttributeError:
            return []

    def preview_rule_resolution(
        self,
        template_ref: str,
        *,
        context: dict[str, Any] | None = None,
        rule_ids: list[str] | None = None,
        apply_rules: bool = True,
    ) -> dict[str, Any]:
        """Evaluate enabled business rules for a template and compute resolved values."""
        template_data = self.get_template(template_ref)
        template_code = str(template_data["code"]).upper()

        eval_ctx = self._collect_template_defaults(template_data.get("sections", []))
        for key, value in (context or {}).items():
            if value is not None and str(value).strip() != "":
                eval_ctx[key] = value

        resolved: dict[str, Any] = dict(context or {})
        matched_rules: list[dict[str, Any]] = []

        if apply_rules:
            allowed_ids = set(rule_ids) if rule_ids is not None else None
            for rule in self._load_enabled_rules():
                if allowed_ids is not None and rule.id not in allowed_ids:
                    continue
                rule_tpl_codes = [
                    str(c).strip().upper()
                    for c in (getattr(rule, "template_codes", None) or [])
                    if str(c).strip()
                ]
                if rule_tpl_codes and template_code not in rule_tpl_codes:
                    continue

                logic = normalize_rule_logic(rule.logic, rule.target_field)
                applicability = logic.get("applicability")
                if applicability is not None and not eval_node(applicability, eval_ctx):
                    continue

                assignments = extract_expected_field_values(logic.get("expectation"))
                if assignments:
                    resolved.update(assignments)
                    eval_ctx.update(assignments)
                    matched_rules.append(
                        {
                            "rule_id": rule.id,
                            "rule_name": rule.name,
                            "priority": rule.priority,
                            "applied_values": assignments,
                        }
                    )

        return {
            "template_code": str(template_data["code"]),
            "matched_rules": matched_rules,
            "resolved_values": resolved,
        }

    def generate_excel(
        self,
        template_ref: str,
        *,
        context: dict[str, Any] | None = None,
        rule_ids: list[str] | None = None,
        apply_rules: bool = True,
    ) -> tuple[str, bytes]:
        """Generate a dynamic .xlsx file, applying matching configured business rules."""
        template_data = self.get_template(template_ref)
        if apply_rules or context:
            resolution = self.preview_rule_resolution(
                template_ref,
                context=context,
                rule_ids=rule_ids,
                apply_rules=apply_rules,
            )
            self._apply_resolved_values(
                template_data.get("sections", []),
                resolution["resolved_values"],
            )
        return build_template_xlsx(template_data)
