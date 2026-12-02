from typing import Any

from fastapi import APIRouter

from app.common.api.dependencies import DbSession
from app.rules.schemas.rule_schema import (
    RuleDeleteOut,
    RuleIn,
    RuleOut,
    ValidationResultOut,
)
from app.rules.services.rules_service import RulesService
from app.submissions.schemas.submission_schema import SubmissionIn

router = APIRouter(tags=["rules"])


@router.get("/rules", response_model=list[RuleOut])
def get_rules(db: DbSession) -> list[dict[str, Any]]:
    """List all configured business validation rules ordered by priority."""
    return RulesService(db).list_rules()


@router.post("/rules", response_model=RuleOut)
def save_rule(rule: RuleIn, db: DbSession) -> dict[str, Any]:
    """Create or update a business rule and increment its version."""
    return RulesService(db).save_rule(rule)


@router.delete("/rules/{rule_id}", response_model=RuleDeleteOut)
def delete_rule(rule_id: str, db: DbSession) -> dict[str, bool]:
    """Soft-disable a business rule."""
    return RulesService(db).disable_rule(rule_id)


@router.post("/validate", response_model=ValidationResultOut)
def validate_preview(sub: SubmissionIn, db: DbSession) -> dict[str, Any]:
    """Validate a submission payload against active field metadata and enabled rules."""
    return RulesService(db).validate_payload(sub.model_dump())
