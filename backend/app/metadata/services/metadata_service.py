from typing import Any

from sqlalchemy.orm import Session

from app.common.utils.constants import DEMO_USERS, FIELD_OPERATORS, FORM_TYPES
from app.fields.services.fields_service import serialize_field
from app.metadata.repositories.metadata_repository import MetadataRepository


class MetadataService:
    """Service assembling dynamic workspace metadata."""

    def __init__(self, db: Session) -> None:
        self.repo = MetadataRepository(db)

    def get_meta(self) -> dict[str, Any]:
        """Return active fields map, form types, field operators, and demo users."""
        mappings = self.repo.fields_repo.get_field_template_mappings()
        fields_map = {
            record.field_id: serialize_field(record, mappings.get(record.field_id))
            for record in self.repo.get_active_fields()
        }
        return {
            "fields": fields_map,
            "form_types": list(FORM_TYPES),
            "field_operators": list(FIELD_OPERATORS),
            "demo_users": list(DEMO_USERS),
        }
