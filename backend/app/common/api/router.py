from fastapi import APIRouter

from app.ai.api.router import router as ai_router
from app.approval_policies.api.router import router as approval_policies_router
from app.approvers.api.router import router as approvers_router
from app.fields.api.router import router as fields_router
from app.health.api.router import router as health_router
from app.metadata.api.router import router as metadata_router
from app.rules.api.router import router as rules_router
from app.submissions.api.router import router as submissions_router
from app.templates.api.router import router as templates_router

api_router = APIRouter(prefix="/api")

api_router.include_router(health_router)
api_router.include_router(metadata_router)
api_router.include_router(fields_router)
api_router.include_router(rules_router)
api_router.include_router(submissions_router)
api_router.include_router(approval_policies_router)
api_router.include_router(approvers_router)
api_router.include_router(ai_router)
api_router.include_router(templates_router)
