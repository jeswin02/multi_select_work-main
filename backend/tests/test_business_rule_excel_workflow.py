import io
import zipfile
from datetime import UTC, datetime
from typing import Any

import pytest

from app.ai.repositories.ai_repository import AIRepository
from app.ai.schemas.ai_schema import AIRequest
from app.ai.services.ai_service import AIService
from app.fields.models.field_metadata import FieldMetadata
from app.fields.repositories.fields_repository import FieldsRepository
from app.rules.models.rule import Rule
from app.rules.repositories.rules_repository import RulesRepository
from app.rules.schemas.rule_schema import RuleIn
from app.rules.services.rules_service import RulesService
from app.templates.models import (
    ExcelTemplate,
    SectionField,
    SectionMaster,
    SectionTable,
    SectionTableColumn,
)
from app.templates.repositories.templates_repository import TemplatesRepository
from app.templates.services.templates_service import TemplatesService
from tests.conftest import FakeSession


def _sample_fields() -> dict[str, FieldMetadata]:
    now = datetime.now(UTC)
    specs = [
        ("customer_type", "Customer Type", "Z001", ["Z001", "ZU01", "Z002"]),
        ("grp", "GRP:", "A", ["A", "B", "C"]),
        ("alliance_code", "ALLIANCE CODE:", "PCSAB", ["PCSAB", "OTHER"]),
        ("chain_no", "CHAIN NO:", "323", []),
        ("sales_organization", "Sales Organization", "", []),
        ("company_code", "Company Code", "5252", ["5252", "7258", "8221"]),
    ]
    return {
        fid: FieldMetadata(
            field_id=fid,
            label=label,
            data_type="string",
            description=label,
            default_value=default_val,
            allowed_values=allowed,
            allowed_operators=["eq", "neq", "in", "not_in", "empty", "not_empty"],
            is_required=False,
            is_active=True,
            sort_order=idx,
            updated_at=now,
        )
        for idx, (fid, label, default_val, allowed) in enumerate(specs, start=1)
    }


def test_multifield_when_then_rule_save_and_ai_draft(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify multi-field WHEN-THEN rules can be drafted by AI and saved without target_field."""
    fields = _sample_fields()
    saved_rules: dict[str, Rule] = {}

    monkeypatch.setattr(FieldsRepository, "list_active", lambda _self: list(fields.values()))
    monkeypatch.setattr(
        AIRepository,
        "get_field_template_mappings",
        lambda _self: {"grp": ["FM"], "alliance_code": ["FM"], "chain_no": ["FM"]},
    )

    def _upsert_rule(
        _self: RulesRepository,
        *,
        rule_id: str,
        name: str,
        description: str,
        form_types: list[str],
        template_codes: list[str] | None = None,
        severity: str,
        enabled: bool,
        logic: dict[str, Any],
        message: str,
        action: str,
        priority: int,
        target_field: str,
    ) -> Rule:
        rec = Rule(
            id=rule_id,
            name=name,
            description=description,
            form_types=form_types,
            template_codes=list(template_codes or []),
            severity=severity,
            enabled=enabled,
            logic=logic,
            message=message,
            action=action,
            priority=priority,
            version=1,
            updated_at=datetime.now(UTC),
            target_field=target_field,
        )
        saved_rules[rule_id] = rec
        return rec

    monkeypatch.setattr(RulesRepository, "upsert", _upsert_rule)
    monkeypatch.setenv("OPENAI_API_KEY", "")

    ai = AIService(FakeSession())  # type: ignore[arg-type]
    draft = ai.draft_rule(
        AIRequest(
            prompt=(
                "WHEN Customer Type is ZU01 and GRP is A "
                "THEN Alliance Code = PCSAB and Chain No = 999"
            ),
            template_codes=["FM"],
        )
    )
    assert draft["ai_mode"] == "demo"
    assert draft["template_codes"] == ["FM"]
    assert draft["logic"]["applicability"] == {
        "all": [
            {"field": "customer_type", "op": "eq", "value": "ZU01"},
            {"field": "grp", "op": "eq", "value": "A"},
        ]
    }
    assert draft["logic"]["expectation"] == {
        "all": [
            {"field": "alliance_code", "op": "eq", "value": "PCSAB"},
            {"field": "chain_no", "op": "eq", "value": "999"},
        ]
    }

    # Save without explicitly passing target_field or message
    svc = RulesService(FakeSession())  # type: ignore[arg-type]
    saved = svc.save_rule(
        RuleIn(
            name="FM ZU01 Defaults",
            template_codes=draft["template_codes"],
            logic=draft["logic"],
        )
    )
    assert saved["target_field"] == "alliance_code"
    assert saved["template_codes"] == ["FM"]
    assert saved["id"] in saved_rules


def test_rule_driven_excel_generation_for_fm_and_mdm(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify matching business rules override FM field and MDM table column values in Excel."""
    now = datetime.now(UTC)
    fields = _sample_fields()

    fm_tpl = ExcelTemplate(
        id="tpl_fm",
        code="FM",
        name="FM Form",
        form_type="Customer Master Data",
        workbook_config={"default_sheet": "FM Form"},
        is_active=True,
        updated_at=now,
    )
    fm_sec = SectionMaster(
        id="sec_fm_main",
        template=fm_tpl,
        code="fm_main",
        title="FM Main",
        sheet_name="FM Form",
        section_type="form",
        layout_mode="vertical_kv",
        sort_order=1,
        is_active=True,
        updated_at=now,
    )
    SectionField(
        id="sf_fm_grp",
        section=fm_sec,
        field_id="grp",
        field_metadata=fields["grp"],
        label_override="GRP:",
        default_value_override="A",
        sort_order=1,
        is_active=True,
        updated_at=now,
    )
    SectionField(
        id="sf_fm_chain",
        section=fm_sec,
        field_id="chain_no",
        field_metadata=fields["chain_no"],
        label_override="CHAIN NO:",
        default_value_override="323",
        sort_order=2,
        is_active=True,
        updated_at=now,
    )

    mdm_tpl = ExcelTemplate(
        id="tpl_mdm",
        code="MDM",
        name="MDM Form",
        form_type="Customer Master Data",
        workbook_config={"default_sheet": "FORM"},
        is_active=True,
        updated_at=now,
    )
    mdm_sec = SectionMaster(
        id="sec_mdm_main",
        template=mdm_tpl,
        code="main_section",
        title="Main Section",
        sheet_name="FORM",
        section_type="composite",
        layout_mode="grid",
        sort_order=1,
        is_active=True,
        updated_at=now,
    )
    mdm_tbl = SectionTable(
        id="tbl_sales_area",
        section=mdm_sec,
        code="sales_area",
        title="Sales Area",
        row_label="SALES AREA :",
        table_layout="columnar",
        min_rows=2,
        sort_order=1,
        is_active=True,
        updated_at=now,
    )
    SectionTableColumn(
        id="col_sa_org",
        table=mdm_tbl,
        field_id="sales_organization",
        field_metadata=fields["sales_organization"],
        column_key="sales_org",
        header_label="Sales Org.",
        default_value="3020",
        sort_order=1,
        is_active=True,
        updated_at=now,
    )

    fm_rule = Rule(
        id="BR-FM-01",
        name="FM Chain override",
        description="",
        form_types=["Customer Master Data"],
        template_codes=["FM"],
        severity="error",
        enabled=True,
        logic={
            "applicability": {"field": "customer_type", "op": "eq", "value": "ZU01"},
            "expectation": {"field": "chain_no", "op": "eq", "value": "777"},
        },
        message="Chain must be 777",
        action="REJECT",
        priority=10,
        version=1,
        updated_at=now,
        target_field="chain_no",
    )
    mdm_rule = Rule(
        id="BR-MDM-01",
        name="MDM Sales Org override",
        description="",
        form_types=["Customer Master Data"],
        template_codes=["MDM"],
        severity="error",
        enabled=True,
        logic={
            "applicability": {"field": "customer_type", "op": "eq", "value": "ZU01"},
            "expectation": {"field": "sales_organization", "op": "eq", "value": "4099"},
        },
        message="Sales Org must be 4099",
        action="REJECT",
        priority=10,
        version=1,
        updated_at=now,
        target_field="sales_organization",
    )

    monkeypatch.setattr(
        TemplatesRepository,
        "get_by_code_or_id",
        lambda _self, ref: fm_tpl if ref.upper() == "FM" else mdm_tpl,
    )
    monkeypatch.setattr(RulesRepository, "list_enabled", lambda _self: [fm_rule, mdm_rule])

    svc = TemplatesService(FakeSession())  # type: ignore[arg-type]

    # FM generation applies only BR-FM-01 when customer_type=ZU01
    fm_preview = svc.preview_rule_resolution("FM", context={"customer_type": "ZU01"})
    assert [r["rule_id"] for r in fm_preview["matched_rules"]] == ["BR-FM-01"]
    assert fm_preview["resolved_values"]["chain_no"] == "777"

    fm_name, fm_bytes = svc.generate_excel("FM", context={"customer_type": "ZU01"})
    assert fm_name == "FM_template.xlsx"
    with zipfile.ZipFile(io.BytesIO(fm_bytes), "r") as zf:
        fm_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        assert "777" in fm_xml

    # MDM generation applies only BR-MDM-01 and populates Sales Org. column
    mdm_preview = svc.preview_rule_resolution("MDM", context={"customer_type": "ZU01"})
    assert [r["rule_id"] for r in mdm_preview["matched_rules"]] == ["BR-MDM-01"]
    assert mdm_preview["resolved_values"]["sales_organization"] == "4099"

    mdm_name, mdm_bytes = svc.generate_excel("MDM", context={"customer_type": "ZU01"})
    assert mdm_name == "MDM_template.xlsx"
    with zipfile.ZipFile(io.BytesIO(mdm_bytes), "r") as zf:
        mdm_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        assert "4099" in mdm_xml


def test_vercel_ai_gateway_conditional_routing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify Vercel AI Gateway is selected conditionally when VERCEL_AI_GATEWAY is set."""
    from app.common.settings import Settings

    monkeypatch.setenv("VERCEL_AI_GATEWAY", "vck_local_test_key")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-regular-key")
    provider, key, base_url, model = Settings().configured_ai_target()
    assert provider == "vercel-ai-gateway"
    assert key == "vck_local_test_key"
    assert base_url == "https://ai-gateway.vercel.sh/v1"
    assert model == "openai/gpt-4.1-mini"

    monkeypatch.setenv("VERCEL_AI_GATEWAY", "")
    provider2, key2, base_url2, _model2 = Settings().configured_ai_target()
    assert provider2 == "openai"
    assert key2 == "sk-regular-key"
    assert base_url2 is None
