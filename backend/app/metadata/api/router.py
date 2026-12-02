from typing import Any

from fastapi import APIRouter

from app.common.api.dependencies import DbSession
from app.metadata.schemas.metadata_schema import MetaOut
from app.metadata.services.metadata_service import MetadataService

router = APIRouter(tags=["metadata"])


@router.get("/meta", response_model=MetaOut)
def get_meta(db: DbSession) -> dict[str, Any]:
    """Return active fields, form types, allowed operators, and demo users."""
    return MetadataService(db).get_meta()
