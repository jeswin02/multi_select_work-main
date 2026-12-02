from typing import Any

from fastapi import APIRouter

from app.common.api.dependencies import DbSession
from app.fields.schemas.field_schema import FieldDeactivateOut, FieldMetadataIn, FieldMetadataOut
from app.fields.services.fields_service import FieldsService

router = APIRouter(tags=["fields"])


@router.get("/fields", response_model=list[FieldMetadataOut])
def get_fields(db: DbSession) -> list[dict[str, Any]]:
    """Return all active field metadata definitions."""
    return FieldsService(db).list_fields()


@router.post("/fields", response_model=FieldMetadataOut)
def save_field(field: FieldMetadataIn, db: DbSession) -> dict[str, Any]:
    """Create or update dynamic field metadata."""
    return FieldsService(db).save_field(field)


@router.delete("/fields/{field_id}", response_model=FieldDeactivateOut)
def deactivate_field(field_id: str, db: DbSession) -> dict[str, bool]:
    """Deactivate a custom field when not referenced by active rules."""
    return FieldsService(db).deactivate_field(field_id)
