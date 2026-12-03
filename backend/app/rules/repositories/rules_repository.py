from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.models.base import utc_now
from app.common.repositories.base import BaseRepository
from app.rules.models.rule import Rule


class RulesRepository(BaseRepository[Rule]):
    """PostgreSQL repository for business validation rules."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def list_all(self) -> list[Rule]:
        """Return all rules ordered by ascending priority."""
        stmt = select(Rule).order_by(Rule.priority.asc())
        return list(self.db.scalars(stmt).all())

    def list_enabled(self) -> list[Rule]:
        """Return enabled rules ordered by ascending priority."""
        stmt = select(Rule).where(Rule.enabled.is_(True)).order_by(Rule.priority.asc())
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, rule_id: str) -> Rule | None:
        """Fetch a single rule by ID."""
        return self.db.get(Rule, rule_id)

    def upsert(
        self,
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
        """Create or update a rule, incrementing version on update."""
        existing = self.get_by_id(rule_id)
        now = utc_now()
        codes = list(template_codes or [])
        if existing is not None:
            existing.name = name
            existing.description = description
            existing.form_types = form_types
            existing.template_codes = codes
            existing.severity = severity
            existing.enabled = enabled
            existing.logic = logic
            existing.message = message
            existing.action = action
            existing.priority = priority
            existing.version = existing.version + 1
            existing.updated_at = now
            existing.target_field = target_field
            record = existing
        else:
            record = Rule(
                id=rule_id,
                name=name,
                description=description,
                form_types=form_types,
                template_codes=codes,
                severity=severity,
                enabled=enabled,
                logic=logic,
                message=message,
                action=action,
                priority=priority,
                version=1,
                updated_at=now,
                target_field=target_field,
            )
            self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def disable(self, rule_id: str) -> bool:
        """Soft-disable a rule and increment its version; return False if missing."""
        record = self.get_by_id(rule_id)
        if record is None:
            return False
        record.enabled = False
        record.version = record.version + 1
        record.updated_at = utc_now()
        self.db.commit()
        return True
