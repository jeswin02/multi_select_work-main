"""ASGI entrypoint exposing the refactored FastAPI application."""

from app.main import app

__all__ = ["app"]
