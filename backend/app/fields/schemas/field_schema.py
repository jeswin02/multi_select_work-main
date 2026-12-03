from typing import Any

from pydantic import BaseModel, Field


class FieldMetadataIn(BaseModel):
    """Input payload for creating or updating dynamic field metadata."""

    field_id: str
    label: str
    data_type: str = "string"
    description: str = ""
    default_value: Any = None
    allowed_values: list[Any] = Field(default_factory=list)
    allowed_operators: list[str] = Field(default_factory=list)
    is_required: bool = False
    is_active: bool = True


class FieldMetadataOut(BaseModel):
    """Serialized active field metadata returned to clients."""

    field_id: str
    label: str
    type: str
    description: str
    default_value: Any = None
    allowed_values: list[Any] = Field(default_factory=list)
    allowed_operators: list[str] = Field(default_factory=list)
    is_required: bool = False
    template_codes: list[str] = Field(default_factory=list)


class FieldDeactivateOut(BaseModel):
    """Response returned when deactivating a custom field."""

    ok: bool
