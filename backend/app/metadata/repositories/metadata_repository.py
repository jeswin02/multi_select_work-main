from sqlalchemy.orm import Session

from app.fields.models.field_metadata import FieldMetadata
from app.fields.repositories.fields_repository import FieldsRepository


class MetadataRepository:
    """Repository providing metadata backed by active field definitions."""

    def __init__(self, db: Session) -> None:
        self.fields_repo = FieldsRepository(db)

    def get_active_fields(self) -> list[FieldMetadata]:
        """Return active field metadata records."""
        return self.fields_repo.list_active()
