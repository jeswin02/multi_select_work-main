from sqlalchemy import text
from sqlalchemy.orm import Session

from app.common.repositories.base import BaseRepository


class HealthRepository(BaseRepository[object]):
    """Repository for checking PostgreSQL connectivity."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def ping(self) -> bool:
        """Execute a lightweight database check."""
        self.db.execute(text("SELECT 1"))
        return True
