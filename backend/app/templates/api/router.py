from typing import Any

from fastapi import APIRouter
from fastapi.responses import Response

from app.common.api.dependencies import DbSession
from app.templates.schemas.template_schema import (
    DeleteResultOut,
    ExcelTemplateIn,
    ExcelTemplateOut,
    GenerateTemplateIn,
    RuleResolutionPreviewOut,
    SectionFieldIn,
    SectionMasterIn,
    SectionTableColumnIn,
    SectionTableIn,
)
from app.templates.services.templates_service import TemplatesService

router = APIRouter(tags=["templates"])

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/templates", response_model=list[ExcelTemplateOut])
def list_templates(db: DbSession) -> list[dict[str, Any]]:
    """List all active Excel templates and their section/table metadata."""
    return TemplatesService(db).list_templates()


@router.post("/templates", response_model=ExcelTemplateOut)
def save_template(payload: ExcelTemplateIn, db: DbSession) -> dict[str, Any]:
    """Create or update an Excel template definition."""
    return TemplatesService(db).save_template(payload)


@router.post("/templates/{template_ref}/sections", response_model=ExcelTemplateOut)
def save_section(
    template_ref: str,
    payload: SectionMasterIn,
    db: DbSession,
) -> dict[str, Any]:
    """Create or update a section or subsection inside an Excel template."""
    return TemplatesService(db).save_section(template_ref, payload)


@router.delete("/templates/sections/{section_id}", response_model=DeleteResultOut)
def delete_section(section_id: str, db: DbSession) -> dict[str, Any]:
    """Delete a section and its nested subsections, fields, and tables."""
    return TemplatesService(db).delete_section(section_id)


@router.post("/templates/sections/{section_id}/fields", response_model=ExcelTemplateOut)
def save_section_field(
    section_id: str,
    payload: SectionFieldIn,
    db: DbSession,
) -> dict[str, Any]:
    """Add or update a dynamic field placement inside a section."""
    return TemplatesService(db).save_section_field(section_id, payload)


@router.delete("/templates/fields/{section_field_id}", response_model=DeleteResultOut)
def delete_section_field(section_field_id: str, db: DbSession) -> dict[str, Any]:
    """Remove a field placement from a section."""
    return TemplatesService(db).delete_section_field(section_field_id)


@router.post("/templates/sections/{section_id}/tables", response_model=ExcelTemplateOut)
def save_section_table(
    section_id: str,
    payload: SectionTableIn,
    db: DbSession,
) -> dict[str, Any]:
    """Create or update a dynamic table inside a section or subsection."""
    return TemplatesService(db).save_section_table(section_id, payload)


@router.delete("/templates/tables/{table_id}", response_model=DeleteResultOut)
def delete_section_table(table_id: str, db: DbSession) -> dict[str, Any]:
    """Delete a dynamic table and its columns."""
    return TemplatesService(db).delete_section_table(table_id)


@router.post("/templates/tables/{table_id}/columns", response_model=ExcelTemplateOut)
def save_table_column(
    table_id: str,
    payload: SectionTableColumnIn,
    db: DbSession,
) -> dict[str, Any]:
    """Create or update a dynamic column inside a section table."""
    return TemplatesService(db).save_table_column(table_id, payload)


@router.delete("/templates/columns/{column_id}", response_model=DeleteResultOut)
def delete_table_column(column_id: str, db: DbSession) -> dict[str, Any]:
    """Delete a dynamic column from a section table."""
    return TemplatesService(db).delete_table_column(column_id)


@router.post("/templates/{template_ref}/preview-rules", response_model=RuleResolutionPreviewOut)
def preview_template_rules(
    template_ref: str,
    payload: GenerateTemplateIn,
    db: DbSession,
) -> dict[str, Any]:
    """Preview which configured business rules match and what field values they resolve."""
    return TemplatesService(db).preview_rule_resolution(
        template_ref,
        context=payload.context,
        rule_ids=payload.rule_ids,
        apply_rules=payload.apply_rules,
    )


@router.post("/templates/{template_ref}/generate")
def generate_template(
    template_ref: str,
    payload: GenerateTemplateIn,
    db: DbSession,
) -> Response:
    """Generate and download an .xlsx workbook using template config and matching rules."""
    filename, content = TemplatesService(db).generate_excel(
        template_ref,
        context=payload.context,
        rule_ids=payload.rule_ids,
        apply_rules=payload.apply_rules,
    )
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/templates/{template_ref}/download")
def download_template(template_ref: str, db: DbSession) -> Response:
    """Dynamically generate and download an .xlsx workbook for the template code or ID."""
    filename, content = TemplatesService(db).generate_excel(template_ref)
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
