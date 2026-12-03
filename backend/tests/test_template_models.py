import io
import zipfile
from datetime import UTC, datetime
from xml.etree import ElementTree

from app.common.models.base import Base
from app.fields.models.field_metadata import FieldMetadata
from app.templates.models import (
    ExcelTemplate,
    SectionField,
    SectionMaster,
    SectionTable,
    SectionTableColumn,
)
from app.templates.models.seed_data import FM_SECTION_FIELDS, TEMPLATE_FIELDS
from app.templates.services.excel_generator import build_template_xlsx
from app.templates.services.templates_service import serialize_template


def test_template_tables_registered_on_metadata() -> None:
    """Ensure all Excel template tables and foreign keys exist in SQLAlchemy metadata."""
    expected_tables = {
        "excel_templates",
        "section_master",
        "section_fields",
        "section_tables",
        "section_table_columns",
    }
    assert expected_tables.issubset(Base.metadata.tables.keys())

    section_master = Base.metadata.tables["section_master"]
    fk_targets = {fk.target_fullname for fk in section_master.foreign_keys}
    assert "excel_templates.id" in fk_targets
    assert "section_master.id" in fk_targets

    section_fields = Base.metadata.tables["section_fields"]
    field_fk_targets = {fk.target_fullname for fk in section_fields.foreign_keys}
    assert "section_master.id" in field_fk_targets
    assert "field_metadata.field_id" in field_fk_targets

    section_tables = Base.metadata.tables["section_tables"]
    table_fk_targets = {fk.target_fullname for fk in section_tables.foreign_keys}
    assert "section_master.id" in table_fk_targets

    section_table_cols = Base.metadata.tables["section_table_columns"]
    col_fk_targets = {fk.target_fullname for fk in section_table_cols.foreign_keys}
    assert "section_tables.id" in col_fk_targets
    assert "field_metadata.field_id" in col_fk_targets


def test_fm_seed_serialization_and_xlsx_generation() -> None:
    """Verify FM seeded fields serialize and generate a valid styled .xlsx workbook."""
    now = datetime.now(UTC)
    fields_by_id = {
        fid: FieldMetadata(
            field_id=fid,
            label=str(meta["label"]),
            data_type=str(meta["type"]),
            description=str(meta.get("description", "")),
            default_value=meta.get("default_value"),
            allowed_values=list(meta.get("allowed_values", [])),
            allowed_operators=list(meta.get("allowed_operators", [])),
            is_required=bool(meta.get("is_required", False)),
            is_active=True,
            sort_order=idx,
            updated_at=now,
        )
        for idx, (fid, meta) in enumerate(TEMPLATE_FIELDS.items(), start=1)
    }

    fm_template = ExcelTemplate(
        id="tpl_fm",
        code="FM",
        name="PCH DC560 AB RX Master National FM Form",
        form_type="Customer Master Data",
        workbook_config={"default_sheet": "FM Form", "font_family": "Arial", "font_size": 10},
        updated_at=now,
    )
    fm_main = SectionMaster(
        id="sec_fm_main",
        template=fm_template,
        code="fm_main",
        title="PCH DC560 AB RX Master National FM Form",
        sheet_name="FM Form",
        section_type="form",
        layout_mode="vertical_kv",
        sort_order=1,
        updated_at=now,
    )
    for item in FM_SECTION_FIELDS:
        SectionField(
            id=item["id"],
            section=fm_main,
            field_id=item["field_id"],
            field_metadata=fields_by_id[item["field_id"]],
            label_override=item["label_override"],
            default_value_override=item["default_value_override"],
            sort_order=item["sort_order"],
            excel_config=item["excel_config"],
            updated_at=now,
        )

    serialized = serialize_template(fm_template)
    filename, xlsx_bytes = build_template_xlsx(serialized)
    assert filename == "FM_template.xlsx"

    with zipfile.ZipFile(io.BytesIO(xlsx_bytes), "r") as zf:
        assert "xl/worksheets/sheet1.xml" in zf.namelist()
        sheet_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        ElementTree.fromstring(sheet_xml)
        assert "GRP:" in sheet_xml
        assert "PCSAB" in sheet_xml
        assert "NATPOL - NATIONAL POLICY" in sheet_xml


def test_mdm_hierarchy_and_xlsx_generation() -> None:
    """Verify MDM nested subsections and dynamic tables generate a valid .xlsx workbook."""
    now = datetime.now(UTC)
    maint_field = FieldMetadata(
        field_id="maintenance_level_profil",
        label="MAINTENANCE LEVEL PROFIL / NIVEAU D'ENTRETIEN :",
        data_type="string",
        updated_at=now,
    )
    req_field = FieldMetadata(
        field_id="requestor",
        label="Demandeur / Requestor :",
        data_type="string",
        updated_at=now,
    )

    mdm_template = ExcelTemplate(
        id="tpl_mdm",
        code="MDM",
        name="MDM Customer Master Form",
        form_type="Customer Master Data",
        workbook_config={"default_sheet": "FORM - FORMULAIRE New"},
        updated_at=now,
    )
    mdm_main = SectionMaster(
        id="sec_mdm_main",
        template=mdm_template,
        code="main_section",
        title="CREATION / CRÉATION",
        sheet_name="FORM - FORMULAIRE New",
        section_type="composite",
        layout_mode="grid",
        sort_order=1,
        style_config={"header_bg_color": "#3B6E9C", "header_text_color": "#FFFFFF"},
        updated_at=now,
    )
    SectionField(
        id="sf_mdm_maint",
        section=mdm_main,
        field_id="maintenance_level_profil",
        field_metadata=maint_field,
        default_value_override="CAN3 CAN Pharma\n8221/3020/DC/MS",
        sort_order=1,
        excel_config={"fill_color": "#C4D79B"},
        updated_at=now,
    )
    mdm_only_sub = SectionMaster(
        id="sec_mdm_only",
        template=mdm_template,
        parent_section=mdm_main,
        code="mdm_section_only",
        title="MDM SECTION ONLY / RÉSERVÉ À MDM SEULEMENT",
        sheet_name="FORM - FORMULAIRE New",
        section_type="composite",
        layout_mode="grid",
        sort_order=1,
        style_config={"header_bg_color": "#C00000", "header_text_color": "#FFFFFF"},
        updated_at=now,
    )
    sales_area_table = SectionTable(
        id="tbl_mdm_sales_area",
        section=mdm_only_sub,
        code="sales_area",
        title="Sales Area",
        row_label="SALES AREA / NIVEAU VENTES :",
        table_layout="columnar",
        min_rows=6,
        allow_add_rows=True,
        sort_order=1,
        updated_at=now,
    )
    SectionTableColumn(
        id="col_sales_org",
        table=sales_area_table,
        column_key="sales_org",
        header_label="Sales Org.",
        default_value="3020",
        is_required=True,
        sort_order=1,
        updated_at=now,
    )
    SectionTableColumn(
        id="col_dc",
        table=sales_area_table,
        column_key="dc",
        header_label="DC",
        default_value="DC",
        is_required=True,
        sort_order=2,
        updated_at=now,
    )
    SectionTableColumn(
        id="col_division",
        table=sales_area_table,
        column_key="division",
        header_label="Division",
        default_value="MS",
        is_required=True,
        sort_order=3,
        updated_at=now,
    )

    bill_to = SectionMaster(
        id="sec_mdm_bill_to",
        template=mdm_template,
        code="customer_general_bill_to",
        title="CUSTOMER GENERAL INFORMATION - BILL TO",
        sheet_name="FORM - FORMULAIRE New",
        section_type="form",
        layout_mode="grid",
        sort_order=2,
        updated_at=now,
    )
    SectionField(
        id="sf_mdm_requestor",
        section=bill_to,
        field_id="requestor",
        field_metadata=req_field,
        default_value_override="AMANDA FLOYD",
        sort_order=1,
        updated_at=now,
    )

    serialized = serialize_template(mdm_template)
    assert len(serialized["sections"]) == 2
    assert len(serialized["sections"][0]["subsections"]) == 1
    assert serialized["sections"][0]["subsections"][0]["tables"][0]["min_rows"] == 6

    filename, xlsx_bytes = build_template_xlsx(serialized)
    assert filename == "MDM_template.xlsx"

    with zipfile.ZipFile(io.BytesIO(xlsx_bytes), "r") as zf:
        sheet_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        ElementTree.fromstring(sheet_xml)
        assert "Sales Org." in sheet_xml
        assert "3020" in sheet_xml
        assert "AMANDA FLOYD" in sheet_xml
