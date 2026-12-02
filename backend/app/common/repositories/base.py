from typing import Generic, TypeVar

from sqlalchemy.orm import Session

ModelT = TypeVar("ModelT")


class BaseRepository(Generic[ModelT]):
    """Base SQLAlchemy 2 repository holding an active session."""

    def __init__(self, db: Session) -> None:
        self.db = db
