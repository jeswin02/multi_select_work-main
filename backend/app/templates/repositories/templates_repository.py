from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.common.models.base import utc_now
from app.common.repositories.base import BaseRepository
from app.fields.models.field_metadata import FieldMetadata
from app.templates.models.excel_template import ExcelTemplate
from app.templates.models.section_field import SectionField
from app.templates.models.section_master import SectionMaster
from app.templates.models.section_table import SectionTable
from app.templates.models.section_table_column import SectionTableColumn
from app.templates.models.seed_data import (
    DEFAULT_SECTION_FIELDS,
    DEFAULT_SECTION_TABLES,
    DEFAULT_SECTIONS,
    DEFAULT_TABLE_COLUMNS,
    DEFAULT_TEMPLATES,
    TEMPLATE_FIELDS,
)


class TemplatesRepository(BaseRepository[ExcelTemplate]):
    """PostgreSQL repository for dynamic Excel templates, sections, fields, and tables."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def _base_template_query(self) -> Any:
        return select(ExcelTemplate).options(
            selectinload(ExcelTemplate.sections)
            .selectinload(SectionMaster.fields)
            .selectinload(SectionField.field_metadata),
            selectinload(ExcelTemplate.sections)
            .selectinload(SectionMaster.tables)
            .selectinload(SectionTable.columns)
            .selectinload(SectionTableColumn.field_metadata),
            selectinload(ExcelTemplate.sections)
            .selectinload(SectionMaster.subsections)
            .selectinload(SectionMaster.fields)
            .selectinload(SectionField.field_metadata),
            selectinload(ExcelTemplate.sections)
            .selectinload(SectionMaster.subsections)
            .selectinload(SectionMaster.tables)
            .selectinload(SectionTable.columns)
            .selectinload(SectionTableColumn.field_metadata),
        )

    def list_active(self) -> list[ExcelTemplate]:
        """Return all active templates ordered by code."""
        stmt = (
            self._base_template_query()
            .where(ExcelTemplate.is_active.is_(True))
            .order_by(ExcelTemplate.code.asc())
        )
        return list(self.db.scalars(stmt).unique().all())

    def get_by_code_or_id(self, template_ref: str) -> ExcelTemplate | None:
        """Fetch an active template by code (case-insensitive) or ID."""
        normalized = template_ref.strip()
        stmt = self._base_template_query().where(
            ExcelTemplate.is_active.is_(True),
            (func.upper(ExcelTemplate.code) == normalized.upper())
            | (ExcelTemplate.id == normalized),
        )
        return self.db.scalars(stmt).unique().first()

    def get_template_by_code(self, code: str) -> ExcelTemplate | None:
        """Fetch a template by exact case-insensitive code."""
        stmt = select(ExcelTemplate).where(func.upper(ExcelTemplate.code) == code.strip().upper())
        return self.db.scalars(stmt).first()

    def upsert_template(
        self,
        *,
        template_id: str,
        code: str,
        name: str,
        description: str,
        form_type: str,
        workbook_config: dict[str, Any],
    ) -> ExcelTemplate:
        """Create or update an ExcelTemplate definition."""
        now = utc_now()
        existing = self.db.get(ExcelTemplate, template_id)
        if existing is not None:
            existing.code = code
            existing.name = name
            existing.description = description
            existing.form_type = form_type
            existing.workbook_config = workbook_config
            existing.version += 1
            existing.updated_at = now
        else:
            existing = ExcelTemplate(
                id=template_id,
                code=code,
                name=name,
                description=description,
                form_type=form_type,
                workbook_config=workbook_config,
                is_active=True,
                version=1,
                created_at=now,
                updated_at=now,
            )
            self.db.add(existing)
        self.db.commit()
        loaded = self.get_by_code_or_id(existing.id)
        return loaded or existing

    def get_section(self, section_id: str) -> SectionMaster | None:
        """Fetch a SectionMaster record by ID."""
        stmt = (
            select(SectionMaster)
            .where(SectionMaster.id == section_id)
            .options(
                selectinload(SectionMaster.fields).selectinload(SectionField.field_metadata),
                selectinload(SectionMaster.tables)
                .selectinload(SectionTable.columns)
                .selectinload(SectionTableColumn.field_metadata),
                selectinload(SectionMaster.subsections),
            )
        )
        return self.db.scalars(stmt).first()

    def get_section_by_template_and_code(
        self,
        template_id: str,
        code: str,
    ) -> SectionMaster | None:
        """Fetch a section within a template by its code."""
        stmt = select(SectionMaster).where(
            SectionMaster.template_id == template_id,
            SectionMaster.code == code,
        )
        return self.db.scalars(stmt).first()

    def upsert_section(
        self,
        *,
        section_id: str,
        template_id: str,
        parent_section_id: str | None,
        code: str,
        title: str,
        description: str,
        sheet_name: str | None,
        section_type: str,
        layout_mode: str,
        sort_order: int,
        is_repeatable: bool,
        style_config: dict[str, Any],
    ) -> SectionMaster:
        """Create or update a SectionMaster record."""
        now = utc_now()
        existing = self.db.get(SectionMaster, section_id)
        if existing is not None:
            existing.parent_section_id = parent_section_id
            existing.code = code
            existing.title = title
            existing.description = description
            existing.sheet_name = sheet_name
            existing.section_type = section_type
            existing.layout_mode = layout_mode
            existing.sort_order = sort_order
            existing.is_repeatable = is_repeatable
            existing.style_config = style_config
            existing.updated_at = now
        else:
            existing = SectionMaster(
                id=section_id,
                template_id=template_id,
                parent_section_id=parent_section_id,
                code=code,
                title=title,
                description=description,
                sheet_name=sheet_name,
                section_type=section_type,
                layout_mode=layout_mode,
                sort_order=sort_order,
                is_repeatable=is_repeatable,
                style_config=style_config,
                visibility_rules=None,
                is_active=True,
                updated_at=now,
            )
            self.db.add(existing)
        self.db.commit()
        return self.get_section(existing.id) or existing

    def delete_section(self, section_id: str) -> bool:
        """Delete a section (cascades to subsections, fields, and tables)."""
        record = self.db.get(SectionMaster, section_id)
        if record is None:
            return False
        self.db.delete(record)
        self.db.commit()
        return True

    def get_section_field(self, section_field_id: str) -> SectionField | None:
        """Fetch a SectionField record by ID."""
        stmt = (
            select(SectionField)
            .where(SectionField.id == section_field_id)
            .options(selectinload(SectionField.field_metadata))
        )
        return self.db.scalars(stmt).first()

    def upsert_section_field(
        self,
        *,
        section_field_id: str,
        section_id: str,
        field_id: str,
        label_override: str | None,
        placeholder: str | None,
        default_value_override: Any,
        is_required_override: bool | None,
        is_readonly: bool,
        is_repeatable: bool,
        max_occurrences: int | None,
        sort_order: int,
        excel_config: dict[str, Any],
    ) -> SectionField:
        """Create or update a SectionField placement."""
        now = utc_now()
        existing = self.db.get(SectionField, section_field_id)
        if existing is not None:
            existing.field_id = field_id
            existing.label_override = label_override
            existing.placeholder = placeholder
            existing.default_value_override = default_value_override
            existing.is_required_override = is_required_override
            existing.is_readonly = is_readonly
            existing.is_repeatable = is_repeatable
            existing.max_occurrences = max_occurrences
            existing.sort_order = sort_order
            existing.excel_config = excel_config
            existing.updated_at = now
        else:
            existing = SectionField(
                id=section_field_id,
                section_id=section_id,
                field_id=field_id,
                label_override=label_override,
                placeholder=placeholder,
                default_value_override=default_value_override,
                is_required_override=is_required_override,
                is_readonly=is_readonly,
                is_repeatable=is_repeatable,
                max_occurrences=max_occurrences,
                sort_order=sort_order,
                excel_config=excel_config,
                is_active=True,
                updated_at=now,
            )
            self.db.add(existing)
        self.db.commit()
        return self.get_section_field(existing.id) or existing

    def delete_section_field(self, section_field_id: str) -> bool:
        """Remove a field placement from a section."""
        record = self.db.get(SectionField, section_field_id)
        if record is None:
            return False
        self.db.delete(record)
        self.db.commit()
        return True

    def get_section_table(self, table_id: str) -> SectionTable | None:
        """Fetch a SectionTable record by ID."""
        stmt = (
            select(SectionTable)
            .where(SectionTable.id == table_id)
            .options(
                selectinload(SectionTable.columns).selectinload(SectionTableColumn.field_metadata)
            )
        )
        return self.db.scalars(stmt).first()

    def get_section_table_by_code(self, section_id: str, code: str) -> SectionTable | None:
        """Fetch a SectionTable by section_id and code."""
        stmt = select(SectionTable).where(
            SectionTable.section_id == section_id,
            SectionTable.code == code,
        )
        return self.db.scalars(stmt).first()

    def upsert_section_table(
        self,
        *,
        table_id: str,
        section_id: str,
        code: str,
        title: str,
        row_label: str | None,
        table_layout: str,
        min_rows: int,
        max_rows: int | None,
        allow_add_rows: bool,
        sort_order: int,
        layout_config: dict[str, Any],
    ) -> SectionTable:
        """Create or update a dynamic SectionTable."""
        now = utc_now()
        existing = self.db.get(SectionTable, table_id)
        if existing is not None:
            existing.code = code
            existing.title = title
            existing.row_label = row_label
            existing.table_layout = table_layout
            existing.min_rows = min_rows
            existing.max_rows = max_rows
            existing.allow_add_rows = allow_add_rows
            existing.sort_order = sort_order
            existing.layout_config = layout_config
            existing.updated_at = now
        else:
            existing = SectionTable(
                id=table_id,
                section_id=section_id,
                code=code,
                title=title,
                row_label=row_label,
                table_layout=table_layout,
                min_rows=min_rows,
                max_rows=max_rows,
                allow_add_rows=allow_add_rows,
                sort_order=sort_order,
                layout_config=layout_config,
                is_active=True,
                updated_at=now,
            )
            self.db.add(existing)
        self.db.commit()
        return self.get_section_table(existing.id) or existing

    def delete_section_table(self, table_id: str) -> bool:
        """Delete a dynamic SectionTable (cascades to columns)."""
        record = self.db.get(SectionTable, table_id)
        if record is None:
            return False
        self.db.delete(record)
        self.db.commit()
        return True

    def get_table_column(self, column_id: str) -> SectionTableColumn | None:
        """Fetch a SectionTableColumn record by ID."""
        stmt = (
            select(SectionTableColumn)
            .where(SectionTableColumn.id == column_id)
            .options(selectinload(SectionTableColumn.field_metadata))
        )
        return self.db.scalars(stmt).first()

    def get_table_column_by_key(
        self,
        table_id: str,
        column_key: str,
    ) -> SectionTableColumn | None:
        """Fetch a SectionTableColumn by table_id and column_key."""
        stmt = select(SectionTableColumn).where(
            SectionTableColumn.table_id == table_id,
            SectionTableColumn.column_key == column_key,
        )
        return self.db.scalars(stmt).first()

    def upsert_table_column(
        self,
        *,
        column_id: str,
        table_id: str,
        field_id: str | None,
        column_key: str,
        header_label: str,
        data_type: str,
        default_value: Any,
        allowed_values: list[Any],
        is_required: bool,
        is_readonly: bool,
        sort_order: int,
        excel_config: dict[str, Any],
    ) -> SectionTableColumn:
        """Create or update a dynamic SectionTableColumn."""
        now = utc_now()
        existing = self.db.get(SectionTableColumn, column_id)
        if existing is not None:
            existing.field_id = field_id
            existing.column_key = column_key
            existing.header_label = header_label
            existing.data_type = data_type
            existing.default_value = default_value
            existing.allowed_values = allowed_values
            existing.is_required = is_required
            existing.is_readonly = is_readonly
            existing.sort_order = sort_order
            existing.excel_config = excel_config
            existing.updated_at = now
        else:
            existing = SectionTableColumn(
                id=column_id,
                table_id=table_id,
                field_id=field_id,
                column_key=column_key,
                header_label=header_label,
                data_type=data_type,
                default_value=default_value,
                allowed_values=allowed_values,
                is_required=is_required,
                is_readonly=is_readonly,
                sort_order=sort_order,
                excel_config=excel_config,
                is_active=True,
                updated_at=now,
            )
            self.db.add(existing)
        self.db.commit()
        return self.get_table_column(existing.id) or existing

    def delete_table_column(self, column_id: str) -> bool:
        """Delete a dynamic column from a SectionTable."""
        record = self.db.get(SectionTableColumn, column_id)
        if record is None:
            return False
        self.db.delete(record)
        self.db.commit()
        return True

    def ensure_default_templates(self) -> None:
        """Idempotently seed FM and MDM templates if no templates have been seeded yet."""
        existing_count = int(self.db.scalar(select(func.count(ExcelTemplate.id))) or 0)
        if existing_count > 0:
            return

        now = utc_now()
        next_sort = int(self.db.scalar(select(func.max(FieldMetadata.sort_order))) or 0) + 1
        for fid, meta in TEMPLATE_FIELDS.items():
            if self.db.get(FieldMetadata, fid) is None:
                self.db.add(
                    FieldMetadata(
                        field_id=fid,
                        label=str(meta["label"]),
                        data_type=str(meta["type"]),
                        description=str(meta.get("description", "")),
                        default_value=meta.get("default_value"),
                        allowed_values=list(meta.get("allowed_values", [])),
                        allowed_operators=list(meta.get("allowed_operators", [])),
                        is_required=bool(meta.get("is_required", False)),
                        is_active=True,
                        sort_order=next_sort,
                        updated_at=now,
                    )
                )
                next_sort += 1
        self.db.flush()

        for tpl in DEFAULT_TEMPLATES:
            if self.db.get(ExcelTemplate, tpl["id"]) is None:
                self.db.add(
                    ExcelTemplate(
                        **tpl,
                        is_active=True,
                        version=1,
                        created_at=now,
                        updated_at=now,
                    )
                )
        self.db.flush()

        for sec in DEFAULT_SECTIONS:
            if self.db.get(SectionMaster, sec["id"]) is None:
                self.db.add(
                    SectionMaster(
                        **sec,
                        visibility_rules=None,
                        is_active=True,
                        updated_at=now,
                    )
                )
        self.db.flush()

        for sf in DEFAULT_SECTION_FIELDS:
            if self.db.get(SectionField, sf["id"]) is None:
                self.db.add(
                    SectionField(
                        **sf,
                        is_readonly=False,
                        is_repeatable=False,
                        max_occurrences=None,
                        is_active=True,
                        updated_at=now,
                    )
                )
        self.db.flush()

        for tbl in DEFAULT_SECTION_TABLES:
            if self.db.get(SectionTable, tbl["id"]) is None:
                self.db.add(
                    SectionTable(
                        **tbl,
                        is_active=True,
                        updated_at=now,
                    )
                )
        self.db.flush()

        for col in DEFAULT_TABLE_COLUMNS:
            if self.db.get(SectionTableColumn, col["id"]) is None:
                self.db.add(
                    SectionTableColumn(
                        **col,
                        data_type="string",
                        is_readonly=False,
                        is_active=True,
                        updated_at=now,
                    )
                )
        self.db.commit()
