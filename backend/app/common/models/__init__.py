"""Shared SQLAlchemy ORM base."""

from app.common.models.base import Base, utc_now

__all__ = ["Base", "utc_now"]
