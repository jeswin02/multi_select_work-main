from typing import Any

from fastapi import APIRouter

from app.common.api.dependencies import DbSession
from app.submissions.schemas.submission_schema import (
    DecisionIn,
    SubmissionCreateOut,
    SubmissionIn,
    SubmissionOut,
)
from app.submissions.services.submissions_service import SubmissionsService

router = APIRouter(tags=["submissions"])


@router.get("/submissions", response_model=list[SubmissionOut])
def get_submissions(
    db: DbSession,
    viewer: str = "business.user",
) -> list[dict[str, Any]]:
    """List submissions visible to the current viewer."""
    return SubmissionsService(db).list_submissions(viewer=viewer)


@router.post(
    "/submissions",
    response_model=SubmissionCreateOut,
    response_model_exclude_none=True,
)
def submit(
    sub: SubmissionIn,
    db: DbSession,
    submitted_by: str = "business.user",
) -> dict[str, Any]:
    """Validate and submit a customer master-data request."""
    return SubmissionsService(db).submit(sub, submitted_by=submitted_by)


@router.post("/submissions/{id}/approve", response_model=SubmissionOut)
def approve(id: str, decision: DecisionIn, db: DbSession) -> dict[str, Any]:
    """Approve a pending submission."""
    return SubmissionsService(db).decide(id, decision, "Approved")


@router.post("/submissions/{id}/reject", response_model=SubmissionOut)
def reject(id: str, decision: DecisionIn, db: DbSession) -> dict[str, Any]:
    """Reject a pending submission."""
    return SubmissionsService(db).decide(id, decision, "Rejected")
