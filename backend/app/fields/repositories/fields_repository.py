from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.common.models.base import utc_now
from app.common.repositories.base import BaseRepository
from app.common.utils.constants import BASE_FIELDS, REQUIRED_BASE_FIELD_IDS
from app.fields.models.field_metadata import FieldMetadata
from app.templates.models.excel_template import ExcelTemplate
from app.templates.models.section_field import SectionField
from app.templates.models.section_master import SectionMaster
from app.templates.models.section_table import SectionTable
from app.templates.models.section_table_column import SectionTableColumn


class FieldsRepository(BaseRepository[FieldMetadata]):
    """PostgreSQL repository for dynamic field metadata."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def list_active(self) -> list[FieldMetadata]:
        """Return all active fields in display order."""
        stmt = (
            select(FieldMetadata)
            .where(FieldMetadata.is_active.is_(True))
            .order_by(FieldMetadata.sort_order.asc(), FieldMetadata.field_id.asc())
        )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, field_id: str) -> FieldMetadata | None:
        """Fetch a field metadata record by ID."""
        return self.db.get(FieldMetadata, field_id)

    def upsert(
        self,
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
        """Create or update a field metadata record."""
        existing = self.get_by_id(field_id)
        now = utc_now()
        if existing is not None:
            existing.label = label
            existing.data_type = data_type
            existing.description = description
            existing.default_value = default_value
            existing.allowed_values = allowed_values
            existing.allowed_operators = allowed_operators
            existing.is_required = is_required
            existing.is_active = is_active
            existing.updated_at = now
            record = existing
        else:
            max_order = self.db.scalar(select(func.max(FieldMetadata.sort_order))) or 0
            record = FieldMetadata(
                field_id=field_id,
                label=label,
                data_type=data_type,
                description=description,
                default_value=default_value,
                allowed_values=allowed_values,
                allowed_operators=allowed_operators,
                is_required=is_required,
                is_active=is_active,
                sort_order=int(max_order) + 1,
                updated_at=now,
            )
            self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def deactivate(self, field_id: str) -> bool:
        """Soft-deactivate a field metadata record; return False if missing."""
        record = self.get_by_id(field_id)
        if record is None:
            return False
        record.is_active = False
        record.updated_at = utc_now()
        self.db.commit()
        return True

    def ensure_base_fields(self) -> None:
        """Seed built-in base fields if they are absent."""
        inserted = False
        for index, (fid, meta) in enumerate(BASE_FIELDS.items(), start=1):
            if self.get_by_id(fid) is None:
                self.db.add(
                    FieldMetadata(
                        field_id=fid,
                        label=str(meta["label"]),
                        data_type=str(meta["type"]),
                        description=str(meta.get("description", "")),
                        default_value=meta.get("default_value"),
                        allowed_values=list(meta.get("allowed_values", [])),
                        allowed_operators=list(meta.get("allowed_operators", [])),
                        is_required=fid in REQUIRED_BASE_FIELD_IDS,
                        is_active=True,
                        sort_order=index,
                        updated_at=utc_now(),
                    )
                )
                inserted = True
        if inserted:
            self.db.commit()

    def get_field_template_mappings(self) -> dict[str, list[str]]:
        """Return active Excel template codes (e.g. FM, MDM) mapped to each field_id."""
        if not hasattr(self.db, "execute"):
            return {}
        mappings: dict[str, set[str]] = {}

        sf_stmt = (
            select(SectionField.field_id, ExcelTemplate.code)
            .join(SectionMaster, SectionField.section_id == SectionMaster.id)
            .join(ExcelTemplate, SectionMaster.template_id == ExcelTemplate.id)
            .where(
                SectionField.is_active.is_(True),
                SectionMaster.is_active.is_(True),
                ExcelTemplate.is_active.is_(True),
            )
        )
        sf_res = self.db.execute(sf_stmt)
        if sf_res is None:
            return {}
        for fid, code in sf_res.all():
            mappings.setdefault(str(fid), set()).add(str(code))

        col_stmt = (
            select(SectionTableColumn.field_id, ExcelTemplate.code)
            .join(SectionTable, SectionTableColumn.table_id == SectionTable.id)
            .join(SectionMaster, SectionTable.section_id == SectionMaster.id)
            .join(ExcelTemplate, SectionMaster.template_id == ExcelTemplate.id)
            .where(
                SectionTableColumn.field_id.is_not(None),
                SectionTableColumn.is_active.is_(True),
                SectionTable.is_active.is_(True),
                SectionMaster.is_active.is_(True),
                ExcelTemplate.is_active.is_(True),
            )
        )
        col_res = self.db.execute(col_stmt)
        if col_res is not None:
            for col_fid, col_code in col_res.all():
                if col_fid:
                    mappings.setdefault(str(col_fid), set()).add(str(col_code))

        return {fid: sorted(codes) for fid, codes in mappings.items()}
