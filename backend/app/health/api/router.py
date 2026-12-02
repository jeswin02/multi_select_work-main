from fastapi import APIRouter

from app.common.api.dependencies import DbSession
from app.health.schemas.health_schema import HealthOut
from app.health.services.health_service import HealthService

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthOut)
def health(db: DbSession) -> dict[str, object]:
    """Return service and AI configuration health."""
    return HealthService(db).get_health()
