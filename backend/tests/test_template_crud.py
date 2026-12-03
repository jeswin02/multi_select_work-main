import io
import zipfile
from datetime import UTC, datetime
from typing import Any

import pytest

from app.fields.models.field_metadata import FieldMetadata
from app.fields.repositories.fields_repository import FieldsRepository
from app.templates.api.router import (
    delete_section,
    delete_section_field,
    delete_section_table,
    delete_table_column,
    download_template,
    list_templates,
    save_section,
    save_section_field,
    save_section_table,
    save_table_column,
    save_template,
)
from app.templates.models import (
    ExcelTemplate,
    SectionField,
    SectionMaster,
    SectionTable,
    SectionTableColumn,
)
from app.templates.repositories.templates_repository import TemplatesRepository
from app.templates.schemas.template_schema import (
    ExcelTemplateIn,
    SectionFieldIn,
    SectionMasterIn,
    SectionTableColumnIn,
    SectionTableIn,
)
from tests.conftest import FakeSession


class _TemplateMemoryStore:
    def __init__(self) -> None:
        now = datetime.now(UTC)
        self.fields: dict[str, FieldMetadata] = {
            "grp": FieldMetadata(
                field_id="grp",
                label="GRP:",
                data_type="string",
                description="Group",
                default_value="A",
                allowed_values=["A", "B"],
                allowed_operators=["eq", "neq"],
                is_required=True,
                is_active=True,
                sort_order=1,
                updated_at=now,
            )
        }
        self.templates: dict[str, ExcelTemplate] = {}
        self.sections: dict[str, SectionMaster] = {}
        self.section_fields: dict[str, SectionField] = {}
        self.tables: dict[str, SectionTable] = {}
        self.columns: dict[str, SectionTableColumn] = {}

    def rebuild_tree(self, template_id: str) -> ExcelTemplate | None:
        tpl = self.templates.get(template_id)
        if tpl is None:
            return None
        secs = [s for s in self.sections.values() if s.template_id == template_id]
        for sec in secs:
            sec.fields = [f for f in self.section_fields.values() if f.section_id == sec.id]
            sec.tables = [t for t in self.tables.values() if t.section_id == sec.id]
            for tbl in sec.tables:
                tbl.columns = [c for c in self.columns.values() if c.table_id == tbl.id]
        tpl.sections = secs
        return tpl


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> Any:
    mem = _TemplateMemoryStore()

    monkeypatch.setattr(FieldsRepository, "get_by_id", lambda _self, fid: mem.fields.get(fid))

    def _upsert_field(
        _self: FieldsRepository,
        *,
        field_id: str,
        label: str,
        data_type: str,
        description: str,
        default_value: Any,
        allowed_values: list[Any],
        allowed_operators: list[str],
        is_required: bool,
        is_active: bool,
    ) -> FieldMetadata:
        rec = FieldMetadata(
            field_id=field_id,
            label=label,
            data_type=data_type,
            description=description,
            default_value=default_value,
            allowed_values=allowed_values,
            allowed_operators=allowed_operators,
            is_required=is_required,
            is_active=is_active,
            sort_order=len(mem.fields) + 1,
            updated_at=datetime.now(UTC),
        )
        mem.fields[field_id] = rec
        return rec

    monkeypatch.setattr(FieldsRepository, "upsert", _upsert_field)

    def _list_active(_self: TemplatesRepository) -> list[ExcelTemplate]:
        return [
            t
            for tid in sorted(mem.templates)
            if (t := mem.rebuild_tree(tid)) is not None and t.is_active
        ]

    def _get_by_code_or_id(_self: TemplatesRepository, ref: str) -> ExcelTemplate | None:
        norm = ref.strip().upper()
        for tpl in mem.templates.values():
            if tpl.code.upper() == norm or tpl.id == ref.strip():
                return mem.rebuild_tree(tpl.id)
        return None

    def _get_tpl_by_code(_self: TemplatesRepository, code: str) -> ExcelTemplate | None:
        for tpl in mem.templates.values():
            if tpl.code.upper() == code.strip().upper():
                return tpl
        return None

    def _upsert_tpl(
        _self: TemplatesRepository,
        *,
        template_id: str,
        code: str,
        name: str,
        description: str,
        form_type: str,
        workbook_config: dict[str, Any],
    ) -> ExcelTemplate:
        now = datetime.now(UTC)
        existing = mem.templates.get(template_id)
        rec = ExcelTemplate(
            id=template_id,
            code=code,
            name=name,
            description=description,
            form_type=form_type,
            workbook_config=workbook_config,
            is_active=True,
            version=(existing.version + 1) if existing else 1,
            created_at=existing.created_at if existing else now,
            updated_at=now,
        )
        mem.templates[template_id] = rec
        return mem.rebuild_tree(template_id) or rec

    def _get_section(_self: TemplatesRepository, sid: str) -> SectionMaster | None:
        return mem.sections.get(sid)

    def _get_sec_by_code(
        _self: TemplatesRepository,
        tid: str,
        code: str,
    ) -> SectionMaster | None:
        for s in mem.sections.values():
            if s.template_id == tid and s.code == code:
                return s
        return None

    def _upsert_section(
        _self: TemplatesRepository,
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
        rec = SectionMaster(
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
            is_active=True,
            updated_at=datetime.now(UTC),
        )
        mem.sections[section_id] = rec
        return rec

    def _delete_section(_self: TemplatesRepository, sid: str) -> bool:
        if sid not in mem.sections:
            return False
        mem.sections.pop(sid)
        for sf_id in [k for k, v in mem.section_fields.items() if v.section_id == sid]:
            mem.section_fields.pop(sf_id)
        for tbl_id in [k for k, v in mem.tables.items() if v.section_id == sid]:
            mem.tables.pop(tbl_id)
            for col_id in [c for c, cv in mem.columns.items() if cv.table_id == tbl_id]:
                mem.columns.pop(col_id)
        return True

    def _upsert_sf(
        _self: TemplatesRepository,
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
        rec = SectionField(
            id=section_field_id,
            section_id=section_id,
            field_id=field_id,
            field_metadata=mem.fields[field_id],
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
            updated_at=datetime.now(UTC),
        )
        mem.section_fields[section_field_id] = rec
        return rec

    def _delete_sf(_self: TemplatesRepository, sf_id: str) -> bool:
        return mem.section_fields.pop(sf_id, None) is not None

    def _get_table(_self: TemplatesRepository, tid: str) -> SectionTable | None:
        return mem.tables.get(tid)

    def _get_table_by_code(
        _self: TemplatesRepository,
        sid: str,
        code: str,
    ) -> SectionTable | None:
        for t in mem.tables.values():
            if t.section_id == sid and t.code == code:
                return t
        return None

    def _upsert_table(
        _self: TemplatesRepository,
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
        rec = SectionTable(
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
            updated_at=datetime.now(UTC),
        )
        mem.tables[table_id] = rec
        return rec

    def _delete_table(_self: TemplatesRepository, tid: str) -> bool:
        if tid not in mem.tables:
            return False
        mem.tables.pop(tid)
        for cid in [c for c, cv in mem.columns.items() if cv.table_id == tid]:
            mem.columns.pop(cid)
        return True

    def _get_col_by_key(
        _self: TemplatesRepository,
        tid: str,
        key: str,
    ) -> SectionTableColumn | None:
        for c in mem.columns.values():
            if c.table_id == tid and c.column_key == key:
                return c
        return None

    def _upsert_col(
        _self: TemplatesRepository,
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
        rec = SectionTableColumn(
            id=column_id,
            table_id=table_id,
            field_id=field_id,
            field_metadata=mem.fields.get(field_id) if field_id else None,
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
            updated_at=datetime.now(UTC),
        )
        mem.columns[column_id] = rec
        return rec

    def _delete_col(_self: TemplatesRepository, cid: str) -> bool:
        return mem.columns.pop(cid, None) is not None

    monkeypatch.setattr(TemplatesRepository, "list_active", _list_active)
    monkeypatch.setattr(TemplatesRepository, "get_by_code_or_id", _get_by_code_or_id)
    monkeypatch.setattr(TemplatesRepository, "get_template_by_code", _get_tpl_by_code)
    monkeypatch.setattr(TemplatesRepository, "upsert_template", _upsert_tpl)
    monkeypatch.setattr(TemplatesRepository, "get_section", _get_section)
    monkeypatch.setattr(TemplatesRepository, "get_section_by_template_and_code", _get_sec_by_code)
    monkeypatch.setattr(TemplatesRepository, "upsert_section", _upsert_section)
    monkeypatch.setattr(TemplatesRepository, "delete_section", _delete_section)
    monkeypatch.setattr(TemplatesRepository, "upsert_section_field", _upsert_sf)
    monkeypatch.setattr(TemplatesRepository, "delete_section_field", _delete_sf)
    monkeypatch.setattr(TemplatesRepository, "get_section_table", _get_table)
    monkeypatch.setattr(TemplatesRepository, "get_section_table_by_code", _get_table_by_code)
    monkeypatch.setattr(TemplatesRepository, "upsert_section_table", _upsert_table)
    monkeypatch.setattr(TemplatesRepository, "delete_section_table", _delete_table)
    monkeypatch.setattr(TemplatesRepository, "get_table_column_by_key", _get_col_by_key)
    monkeypatch.setattr(TemplatesRepository, "upsert_table_column", _upsert_col)
    monkeypatch.setattr(TemplatesRepository, "delete_table_column", _delete_col)

    return FakeSession()


def test_dynamic_template_section_field_and_table_crud(fake_db: Any) -> None:
    """Verify creating, updating, deleting sections, fields, tables, and generating Excel."""
    tpl = save_template(
        ExcelTemplateIn(code="MDM", name="MDM Form", description="Dynamic MDM"),
        fake_db,
    )
    assert tpl["code"] == "MDM"

    # Add Main Section + nested Subsection
    sec = save_section(
        "MDM",
        SectionMasterIn(
            code="main_section",
            title="Main Section",
            section_type="composite",
            layout_mode="grid",
            sort_order=1,
        ),
        fake_db,
    )
    main_id = sec["sections"][0]["id"]

    sub = save_section(
        "MDM",
        SectionMasterIn(
            parent_section_id=main_id,
            code="mdm_only",
            title="MDM SECTION ONLY",
            section_type="composite",
            layout_mode="grid",
            sort_order=1,
        ),
        fake_db,
    )
    sub_id = sub["sections"][0]["subsections"][0]["id"]

    # Add existing field + create new field inline
    save_section_field(
        main_id,
        SectionFieldIn(
            field_id="grp",
            label_override="GRP:",
            default_value_override="A",
            sort_order=1,
        ),
        fake_db,
    )
    f2 = save_section_field(
        main_id,
        SectionFieldIn(
            field_id="custom_region_code",
            label_override="REGION CODE:",
            default_value_override="EAST",
            create_field_if_missing=True,
            data_type="string",
            sort_order=2,
        ),
        fake_db,
    )
    fields = f2["sections"][0]["fields"]
    assert len(fields) == 2
    sf_id = fields[1]["id"]

    # Update field label & default
    f2_edit = save_section_field(
        main_id,
        SectionFieldIn(
            id=sf_id,
            field_id="custom_region_code",
            label_override="REGION CODE UPDATED:",
            default_value_override="WEST",
            sort_order=2,
        ),
        fake_db,
    )
    assert f2_edit["sections"][0]["fields"][1]["default_value"] == "WEST"

    # Add dynamic table & column inside subsection
    tbl = save_section_table(
        sub_id,
        SectionTableIn(
            code="sales_area",
            title="Sales Area",
            row_label="SALES AREA :",
            table_layout="columnar",
            min_rows=3,
        ),
        fake_db,
    )
    table_id = tbl["sections"][0]["subsections"][0]["tables"][0]["id"]

    col = save_table_column(
        table_id,
        SectionTableColumnIn(
            column_key="sales_org",
            header_label="Sales Org.",
            default_value="3020",
            is_required=True,
        ),
        fake_db,
    )
    col_id = col["sections"][0]["subsections"][0]["tables"][0]["columns"][0]["id"]

    # Verify dynamic Excel reflects updated field and dynamic table/column
    dl = download_template("MDM", fake_db)
    assert dl.status_code == 200
    with zipfile.ZipFile(io.BytesIO(dl.body), "r") as zf:
        xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        assert "REGION CODE UPDATED:" in xml
        assert "WEST" in xml
        assert "Sales Org." in xml
        assert "3020" in xml

    # Clean up column, field, table, and section
    assert delete_table_column(col_id, fake_db)["ok"] is True
    assert delete_section_field(sf_id, fake_db)["ok"] is True
    assert delete_section_table(table_id, fake_db)["ok"] is True
    assert delete_section(sub_id, fake_db)["ok"] is True

    listed = list_templates(fake_db)
    assert len(listed[0]["sections"][0]["subsections"]) == 0
    assert len(listed[0]["sections"][0]["fields"]) == 1
