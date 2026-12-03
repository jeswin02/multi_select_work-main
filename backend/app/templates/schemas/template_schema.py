from typing import Any

from pydantic import BaseModel, Field


class SectionTableColumnIn(BaseModel):
    """Input payload for creating or updating a dynamic table column."""

    id: str | None = None
    field_id: str | None = None
    column_key: str
    header_label: str
    data_type: str = "string"
    default_value: Any = None
    allowed_values: list[Any] = Field(default_factory=list)
    is_required: bool = False
    is_readonly: bool = False
    sort_order: int = 100
    excel_config: dict[str, Any] = Field(default_factory=dict)


class SectionTableColumnOut(BaseModel):
    """Serialized dynamic table column."""

    id: str
    field_id: str | None
    column_key: str
    header_label: str
    data_type: str
    default_value: Any
    allowed_values: list[Any]
    is_required: bool
    is_readonly: bool
    sort_order: int
    excel_config: dict[str, Any]


class SectionTableIn(BaseModel):
    """Input payload for creating or updating a dynamic table inside a section."""

    id: str | None = None
    code: str
    title: str
    row_label: str | None = None
    table_layout: str = "columnar"
    min_rows: int = 1
    max_rows: int | None = None
    allow_add_rows: bool = True
    sort_order: int = 100
    layout_config: dict[str, Any] = Field(default_factory=dict)


class SectionTableOut(BaseModel):
    """Serialized dynamic table inside a section or subsection."""

    id: str
    code: str
    title: str
    row_label: str | None
    table_layout: str
    min_rows: int
    max_rows: int | None
    allow_add_rows: bool
    sort_order: int
    layout_config: dict[str, Any]
    columns: list[SectionTableColumnOut]


class SectionFieldIn(BaseModel):
    """Input payload for adding or updating a field inside a section."""

    id: str | None = None
    field_id: str
    label_override: str | None = None
    placeholder: str | None = None
    default_value_override: Any = None
    is_required_override: bool | None = None
    is_readonly: bool = False
    is_repeatable: bool = False
    max_occurrences: int | None = None
    sort_order: int = 100
    excel_config: dict[str, Any] = Field(default_factory=dict)
    create_field_if_missing: bool = False
    data_type: str = "string"
    allowed_values: list[Any] = Field(default_factory=list)


class SectionFieldOut(BaseModel):
    """Serialized field placed inside a template section."""

    id: str
    field_id: str
    label: str
    label_override: str | None
    placeholder: str | None
    data_type: str
    default_value: Any
    default_value_override: Any
    allowed_values: list[Any]
    is_required: bool
    is_required_override: bool | None
    is_readonly: bool
    is_repeatable: bool
    max_occurrences: int | None
    sort_order: int
    excel_config: dict[str, Any]


class SectionMasterIn(BaseModel):
    """Input payload for creating or updating a section or subsection."""

    id: str | None = None
    parent_section_id: str | None = None
    code: str
    title: str
    description: str = ""
    sheet_name: str | None = None
    section_type: str = "form"
    layout_mode: str = "vertical_kv"
    sort_order: int = 100
    is_repeatable: bool = False
    style_config: dict[str, Any] = Field(default_factory=dict)


class SectionMasterOut(BaseModel):
    """Serialized hierarchical section/subsection definition."""

    id: str
    parent_section_id: str | None
    code: str
    title: str
    description: str
    sheet_name: str | None
    section_type: str
    layout_mode: str
    sort_order: int
    is_repeatable: bool
    style_config: dict[str, Any]
    fields: list[SectionFieldOut]
    tables: list[SectionTableOut]
    subsections: list["SectionMasterOut"]


class ExcelTemplateIn(BaseModel):
    """Input payload for creating or updating an Excel template."""

    id: str | None = None
    code: str
    name: str
    description: str = ""
    form_type: str = "Customer Master Data"
    workbook_config: dict[str, Any] = Field(default_factory=dict)


class ExcelTemplateOut(BaseModel):
    """Serialized Excel template with full section, field, and table tree."""

    id: str
    code: str
    name: str
    description: str
    form_type: str
    workbook_config: dict[str, Any]
    is_active: bool
    version: int
    updated_at: str
    sections: list[SectionMasterOut]


class DeleteResultOut(BaseModel):
    """Generic delete confirmation payload."""

    ok: bool
    deleted_id: str


class GenerateTemplateIn(BaseModel):
    """Input payload for generating or previewing an Excel template with business rules."""

    context: dict[str, Any] = Field(default_factory=dict)
    rule_ids: list[str] | None = None
    apply_rules: bool = True


class MatchedRuleSummaryOut(BaseModel):
    """Summary of a business rule matched during Excel template generation."""

    rule_id: str
    rule_name: str
    priority: int
    applied_values: dict[str, Any]


class RuleResolutionPreviewOut(BaseModel):
    """Preview of matched rules and resolved field values for an Excel template."""

    template_code: str
    matched_rules: list[MatchedRuleSummaryOut]
    resolved_values: dict[str, Any]
