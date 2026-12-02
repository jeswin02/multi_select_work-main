from typing import Any

from sqlalchemy.orm import Session

from app.fields.repositories.fields_repository import FieldsRepository
from app.fields.services.fields_service import serialize_field


class AIRepository:
    """Repository providing active field context for AI rule drafting."""

    def __init__(self, db: Session) -> None:
        self.fields_repo = FieldsRepository(db)

    def get_active_fields_map(self) -> dict[str, dict[str, Any]]:
        """Return active field metadata keyed by field_id."""
        return {
            record.field_id: serialize_field(record)
            for record in self.fields_repo.list_active()
        }
