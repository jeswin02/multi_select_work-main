from typing import Any

from fastapi import APIRouter

from app.ai.schemas.ai_schema import AIDraftOut, AIRequest, AIStatusOut, AITestOut
from app.ai.services.ai_service import AIService
from app.common.api.dependencies import DbSession

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status", response_model=AIStatusOut)
def ai_status(db: DbSession) -> dict[str, Any]:
    """Configuration-only OpenAI check."""
    return AIService(db).get_status()


@router.post("/test", response_model=AITestOut)
def ai_test(db: DbSession) -> dict[str, Any]:
    """Perform a live OpenAI connectivity check."""
    return AIService(db).test_connectivity()


@router.post("/draft-rule", response_model=AIDraftOut)
def ai_draft(req: AIRequest, db: DbSession) -> dict[str, Any]:
    """Draft a validation rule from natural language."""
    return AIService(db).draft_rule(req)
