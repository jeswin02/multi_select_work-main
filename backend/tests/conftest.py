from collections.abc import Generator
from copy import deepcopy
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.approval_policies.models.approval_policy import ApprovalPolicy
from app.approvers.models.approver_config import ApproverConfig
from app.common.api.dependencies import get_db
from app.common.utils.constants import BASE_FIELDS, DEFAULT_APPROVERS, REQUIRED_BASE_FIELD_IDS
from app.fields.models.field_metadata import FieldMetadata
from app.main import create_app
from app.rules.models.rule import Rule
from app.submissions.models.submission import Submission


class InMemoryStore:
    """In-memory PostgreSQL-like store for isolated FastAPI endpoint unit tests."""

    def __init__(self) -> None:
        now = datetime.now(UTC)
        self.fields: dict[str, FieldMetadata] = {}
        for idx, (fid, meta) in enumerate(BASE_FIELDS.items(), start=1):
            self.fields[fid] = FieldMetadata(
                field_id=fid,
                label=str(meta["label"]),
                data_type=str(meta["type"]),
                description=str(meta.get("description", "")),
                default_value=deepcopy(meta.get("default_value")),
                allowed_values=deepcopy(list(meta.get("allowed_values", []))),
                allowed_operators=deepcopy(list(meta.get("allowed_operators", []))),
                is_required=fid in REQUIRED_BASE_FIELD_IDS,
                is_active=True,
                sort_order=idx,
                updated_at=now,
            )
        self.rules: dict[str, Rule] = {}
        self.submissions: dict[str, Submission] = {}
        self.approvers: dict[str, ApproverConfig] = {
            ft: ApproverConfig(form_type=ft, approvers=list(users))
            for ft, users in DEFAULT_APPROVERS.items()
        }
        self.policies: dict[str, ApprovalPolicy] = {}


class FakeSession:
    """Minimal SQLAlchemy Session test double."""

    def execute(self, *_args: Any, **_kwargs: Any) -> Any:
        return None

    def close(self) -> None:
        return None


@pytest.fixture
def store() -> InMemoryStore:
    return InMemoryStore()


@pytest.fixture
def client(
    store: InMemoryStore,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient backed by in-memory repositories (no SQLite)."""
    from app.ai.repositories.ai_repository import AIRepository
    from app.approval_policies.repositories.approval_policies_repository import (
        ApprovalPoliciesRepository,
    )
    from app.approvers.repositories.approvers_repository import ApproversRepository
    from app.fields.repositories.fields_repository import FieldsRepository
    from app.fields.services.fields_service import serialize_field
    from app.health.repositories.health_repository import HealthRepository
    from app.metadata.repositories.metadata_repository import MetadataRepository
    from app.rules.repositories.rules_repository import RulesRepository
    from app.submissions.repositories.submissions_repository import SubmissionsRepository

    monkeypatch.setattr(HealthRepository, "ping", lambda _self: True)

    monkeypatch.setattr(
        FieldsRepository,
        "list_active",
        lambda _self: sorted(
            [f for f in store.fields.values() if f.is_active],
            key=lambda f: (f.sort_order, f.field_id),
        ),
    )
    monkeypatch.setattr(
        FieldsRepository,
        "get_by_id",
        lambda _self, fid: store.fields.get(fid),
    )

    def _upsert_field(
        _self: FieldsRepository,
        *,
        field_id: str,
        label: str,
        data_type: str,
        description: str,
        default_value: Any,
        allowed_values: list[Any],
        allowed_operators: list[str],
        is_required: bool,
        is_active: bool,
    ) -> FieldMetadata:
        now = datetime.now(UTC)
        existing = store.fields.get(field_id)
        sort_order = (
            existing.sort_order
            if existing
            else max((f.sort_order for f in store.fields.values()), default=0) + 1
        )
        rec = FieldMetadata(
            field_id=field_id,
            label=label,
            data_type=data_type,
            description=description,
            default_value=default_value,
            allowed_values=allowed_values,
            allowed_operators=allowed_operators,
            is_required=is_required,
            is_active=is_active,
            sort_order=sort_order,
            updated_at=now,
        )
        store.fields[field_id] = rec
        return rec

    def _deactivate_field(_self: FieldsRepository, fid: str) -> bool:
        rec = store.fields.get(fid)
        if rec is None:
            return False
        rec.is_active = False
        rec.updated_at = datetime.now(UTC)
        return True

    monkeypatch.setattr(FieldsRepository, "upsert", _upsert_field)
    monkeypatch.setattr(FieldsRepository, "deactivate", _deactivate_field)

    monkeypatch.setattr(
        MetadataRepository,
        "get_active_fields",
        lambda _self: sorted(
            [f for f in store.fields.values() if f.is_active],
            key=lambda f: (f.sort_order, f.field_id),
        ),
    )
    monkeypatch.setattr(
        AIRepository,
        "get_active_fields_map",
        lambda _self: {
            f.field_id: serialize_field(f)
            for f in sorted(
                [f for f in store.fields.values() if f.is_active],
                key=lambda f: (f.sort_order, f.field_id),
            )
        },
    )

    monkeypatch.setattr(
        RulesRepository,
        "list_all",
        lambda _self: sorted(store.rules.values(), key=lambda r: r.priority),
    )
    monkeypatch.setattr(
        RulesRepository,
        "list_enabled",
        lambda _self: sorted(
            [r for r in store.rules.values() if r.enabled],
            key=lambda r: r.priority,
        ),
    )
    monkeypatch.setattr(RulesRepository, "get_by_id", lambda _self, rid: store.rules.get(rid))

    def _upsert_rule(
        _self: RulesRepository,
        *,
        rule_id: str,
        name: str,
        description: str,
        form_types: list[str],
        template_codes: list[str] | None = None,
        severity: str,
        enabled: bool,
        logic: dict[str, Any],
        message: str,
        action: str,
        priority: int,
        target_field: str,
    ) -> Rule:
        existing = store.rules.get(rule_id)
        version = existing.version + 1 if existing else 1
        rec = Rule(
            id=rule_id,
            name=name,
            description=description,
            form_types=form_types,
            template_codes=list(template_codes or []),
            severity=severity,
            enabled=enabled,
            logic=logic,
            message=message,
            action=action,
            priority=priority,
            version=version,
            updated_at=datetime.now(UTC),
            target_field=target_field,
        )
        store.rules[rule_id] = rec
        return rec

    def _disable_rule(_self: RulesRepository, rid: str) -> bool:
        rec = store.rules.get(rid)
        if rec is None:
            return False
        rec.enabled = False
        rec.version += 1
        rec.updated_at = datetime.now(UTC)
        return True

    monkeypatch.setattr(RulesRepository, "upsert", _upsert_rule)
    monkeypatch.setattr(RulesRepository, "disable", _disable_rule)

    monkeypatch.setattr(
        ApprovalPoliciesRepository,
        "list_all",
        lambda _self: sorted(
            store.policies.values(),
            key=lambda p: (p.priority, -p.updated_at.timestamp()),
        ),
    )
    monkeypatch.setattr(
        ApprovalPoliciesRepository,
        "list_enabled_for_form_type",
        lambda _self, ft: sorted(
            [p for p in store.policies.values() if p.enabled and p.form_type == ft],
            key=lambda p: (p.priority, -p.updated_at.timestamp()),
        ),
    )

    def _upsert_policy(
        _self: ApprovalPoliciesRepository,
        *,
        policy_id: str,
        name: str,
        form_type: str,
        enabled: bool,
        priority: int,
        match_mode: str,
        conditions: list[dict[str, Any]],
        approvers: list[str],
    ) -> ApprovalPolicy:
        rec = ApprovalPolicy(
            id=policy_id,
            name=name,
            form_type=form_type,
            enabled=enabled,
            priority=priority,
            match_mode=match_mode,
            conditions=conditions,
            approvers=approvers,
            updated_at=datetime.now(UTC),
        )
        store.policies[policy_id] = rec
        return rec

    def _delete_policy(_self: ApprovalPoliciesRepository, pid: str) -> bool:
        return store.policies.pop(pid, None) is not None

    monkeypatch.setattr(ApprovalPoliciesRepository, "upsert", _upsert_policy)
    monkeypatch.setattr(ApprovalPoliciesRepository, "delete_by_id", _delete_policy)

    monkeypatch.setattr(
        ApproversRepository,
        "list_all",
        lambda _self: sorted(store.approvers.values(), key=lambda a: a.form_type),
    )
    monkeypatch.setattr(
        ApproversRepository,
        "get_by_form_type",
        lambda _self, ft: store.approvers.get(ft),
    )

    def _upsert_approvers(
        _self: ApproversRepository,
        ft: str,
        approvers: list[str],
    ) -> ApproverConfig:
        rec = ApproverConfig(form_type=ft, approvers=approvers)
        store.approvers[ft] = rec
        return rec

    monkeypatch.setattr(ApproversRepository, "upsert", _upsert_approvers)

    def _create_submission(
        _self: SubmissionsRepository,
        *,
        submission_id: str,
        payload: dict[str, Any],
        validation: dict[str, Any],
        status: str,
        assigned_approver: list[str],
        submitted_by: str,
        approval_policy_id: str | None,
        approval_policy_name: str | None,
        approval_conditions: list[dict[str, Any]],
    ) -> Submission:
        rec = Submission(
            id=submission_id,
            payload=payload,
            validation=validation,
            status=status,
            assigned_approver=assigned_approver,
            submitted_by=submitted_by,
            created_at=datetime.now(UTC),
            approval_policy_id=approval_policy_id,
            approval_policy_name=approval_policy_name,
            approval_conditions=approval_conditions,
        )
        store.submissions[submission_id] = rec
        return rec

    def _save_decision(
        _self: SubmissionsRepository,
        record: Submission,
        *,
        status: str,
        approver: str,
        comments: str,
    ) -> Submission:
        record.status = status
        record.decision_by = approver
        record.decision_at = datetime.now(UTC)
        record.comments = comments
        return record

    monkeypatch.setattr(SubmissionsRepository, "create", _create_submission)
    monkeypatch.setattr(
        SubmissionsRepository,
        "list_all_desc",
        lambda _self: sorted(
            store.submissions.values(),
            key=lambda s: s.created_at,
            reverse=True,
        ),
    )
    monkeypatch.setattr(
        SubmissionsRepository,
        "get_by_id",
        lambda _self, sid: store.submissions.get(sid),
    )
    monkeypatch.setattr(SubmissionsRepository, "save_decision", _save_decision)

    app = create_app()
    # Prevent lifespan from trying to connect to PostgreSQL during unit tests
    app.router.lifespan_context = create_app().router.lifespan_context

    def _override_db() -> Generator[Any, None, None]:
        yield FakeSession()

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=True) as test_client:
        yield test_client
