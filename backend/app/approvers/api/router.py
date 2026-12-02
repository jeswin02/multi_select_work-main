from typing import Any

from fastapi import APIRouter

from app.approvers.schemas.approver_schema import ApproverIn, ApproverOut
from app.approvers.services.approvers_service import ApproversService
from app.common.api.dependencies import DbSession

router = APIRouter(tags=["approvers"])


@router.get("/approvers", response_model=dict[str, list[str]])
def get_approvers(db: DbSession) -> dict[str, list[str]]:
    """Return configured fallback approvers per form type."""
    return ApproversService(db).get_approvers_map()


@router.put("/approvers", response_model=ApproverOut)
def set_approvers(payload: ApproverIn, db: DbSession) -> dict[str, Any]:
    """Update fallback approvers for a form type."""
    return ApproversService(db).set_approvers(payload)
