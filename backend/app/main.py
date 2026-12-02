from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.approvers.repositories.approvers_repository import ApproversRepository
from app.common.api.router import api_router
from app.common.logging_config import configure_logging
from app.common.settings import get_settings
from app.common.utils.db import get_session_factory
from app.fields.repositories.fields_repository import FieldsRepository

settings = get_settings()
logger = configure_logging(settings.log_level)


def seed_reference_data() -> None:
    """Idempotently ensure base fields and fallback approvers exist after Alembic migration."""
    session = get_session_factory()()
    try:
        FieldsRepository(session).ensure_base_fields()
        ApproversRepository(session).ensure_defaults()
    except SQLAlchemyError as exc:
        session.rollback()
        logger.warning("Skipping reference seed check: %s", exc)
    finally:
        session.close()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Application startup/shutdown lifecycle hook."""
    seed_reference_data()
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title="AI Business Rules Demo API",
        version="2.0.0",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(api_router)
    return application


app = create_app()
