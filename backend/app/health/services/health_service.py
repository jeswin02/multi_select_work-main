from sqlalchemy.orm import Session

from app.common.settings import get_settings
from app.health.repositories.health_repository import HealthRepository


class HealthService:
    """Service returning application and OpenAI configuration health."""

    def __init__(self, db: Session) -> None:
        self.repo = HealthRepository(db)

    def get_health(self) -> dict[str, object]:
        """Verify database readiness and report OpenAI key configuration."""
        self.repo.ping()
        settings = get_settings()
        return {
            "status": "ok",
            "openai_configured": bool(settings.configured_openai_key()),
        }
