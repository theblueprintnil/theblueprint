from __future__ import annotations

from contextlib import contextmanager
from types import SimpleNamespace

import pytest
from langgraph.types import Command
from psycopg.rows import dict_row

from agent_engine import agents_workflow as engine
from agent_engine.rules import ComplianceBlockedError
from agent_engine.schemas import (
    ApprovalDecision,
    CaptionVariant,
    ComplianceFlag,
    ComplianceReport,
    ExecutionStatus,
    HumanReviewInput,
    NILBrief,
    RiskType,
    Severity,
)


def _brief() -> NILBrief:
    return NILBrief(
        tenant_id="org-1",
        athlete_id="athlete-1",
        athlete_name="Athlete One",
        brand="Apex Nutrition",
        campaign_title="Launch",
        content_goal="Announce the partnership.",
    )


class _FakeConnection:
    def __init__(self) -> None:
        self.closed = False

    def __enter__(self) -> "_FakeConnection":
        return self

    def __exit__(self, *exc: object) -> bool:
        self.closed = True
        return False


def test_checkpointer_uses_an_autocommit_connection_and_closes_it(monkeypatch):
    connect_calls = []
    savers = []

    def fake_connect(*args, **kwargs):
        connection = _FakeConnection()
        connect_calls.append((args, kwargs, connection))
        return connection

    class FakeSaver:
        def __init__(self, connection) -> None:
            self.connection = connection
            self.setup_calls = 0
            savers.append(self)

        def setup(self) -> None:
            self.setup_calls += 1

    monkeypatch.setattr(engine.psycopg, "connect", fake_connect)
    monkeypatch.setattr(engine, "PostgresSaver", FakeSaver)

    with engine._checkpointer() as checkpointer:
        assert checkpointer.setup_calls == 1
        assert checkpointer.connection.closed is False

    args, kwargs, connection = connect_calls[0]
    assert args == (engine._settings.database_url,)
    assert kwargs == {"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row}
    assert connection.closed is True
    assert len(savers) == 1


def test_start_generation_opens_and_closes_a_checkpointer_around_the_run(monkeypatch):
    events = []

    @contextmanager
    def fake_checkpointer():
        events.append("open")
        yield "saver"
        events.append("close")

    def fake_build_graph(checkpointer):
        events.append(("graph", checkpointer))
        return SimpleNamespace(
            invoke=lambda state, config: {
                "execution_id": "exec-1",
                "thread_id": "thread-1",
                "tenant_id": "org-1",
                "status": ExecutionStatus.PENDING_APPROVAL,
            }
        )

    monkeypatch.setattr(engine, "_checkpointer", fake_checkpointer)
    monkeypatch.setattr(engine, "_build_graph", fake_build_graph)

    result = engine.start_generation(
        organization_id="org-1",
        execution_id="exec-1",
        thread_id="thread-1",
        brief=_brief(),
    )

    assert events == ["open", ("graph", "saver"), "close"]
    assert result == {
        "executionId": "exec-1",
        "threadId": "thread-1",
        "tenantId": "org-1",
        "status": "PENDING_APPROVAL",
        "awaitingApproval": True,
        "publishedPostUrl": None,
    }


def test_resume_generation_resumes_with_a_fresh_checkpointer(monkeypatch):
    events = []
    invoked = []

    @contextmanager
    def fake_checkpointer():
        events.append("open")
        yield "saver"
        events.append("close")

    def fake_build_graph(checkpointer):
        def invoke(state, config):
            invoked.append((state, config))
            return {
                "execution_id": "exec-1",
                "thread_id": "thread-1",
                "tenant_id": "org-1",
                "status": ExecutionStatus.PUBLISHED,
                "published_post_url": "https://publish.example/x",
            }

        return SimpleNamespace(invoke=invoke)

    monkeypatch.setattr(engine, "_checkpointer", fake_checkpointer)
    monkeypatch.setattr(engine, "_build_graph", fake_build_graph)
    monkeypatch.setattr(
        engine._store, "assert_review_target", lambda *args: {"status": "APPROVED"}
    )

    review = HumanReviewInput(decision=ApprovalDecision.APPROVED, reviewer_id="user-1")
    result = engine.resume_generation(
        organization_id="org-1",
        execution_id="exec-1",
        thread_id="thread-1",
        review=review,
    )

    state, config = invoked[0]
    assert isinstance(state, Command)
    assert state.resume == {"decision": "APPROVED", "reviewerId": "user-1", "feedback": None}
    assert config == {"configurable": {"thread_id": "thread-1"}}
    assert events == ["open", "close"]
    assert result["status"] == "PUBLISHED"
    assert result["publishedPostUrl"] == "https://publish.example/x"


class _FakeStore:
    def __init__(self, row: dict | None) -> None:
        self.row = row
        self.calls: list[tuple] = []

    def get_execution(self, organization_id: str, execution_id: str):
        return self.row

    def persist_pending_approval(self, *args) -> None:
        self.calls.append(("persist_pending_approval", args))

    def record_gate_decision(self, organization_id: str, execution_id: str, *, payload):
        self.calls.append(("record_gate_decision", payload))

    def set_status(self, organization_id: str, execution_id: str, status, *, allowed=()):
        self.calls.append(("set_status", status, allowed))

    def mark_published(self, organization_id: str, execution_id: str, url: str) -> None:
        self.calls.append(("mark_published", url))


def _policy(**overrides):
    values = {"autonomyThresholdMinorUnits": 25000, "autonomyKillSwitch": False}
    values.update(overrides)
    return lambda organization_id: values


def _clean_caption() -> CaptionVariant:
    return CaptionVariant(
        id="v1",
        platform="instagram",
        text="#ad Game day prep starts with hydration.",
        hashtags=["#ApexNutrition"],
    )


def _blocked_report() -> ComplianceReport:
    return ComplianceReport(
        score=0.55,
        flags=[
            ComplianceFlag(
                risk_type=RiskType.NCAA_ELIGIBILITY,
                severity=Severity.CRITICAL,
                flag_message="v1: wording implies pay-for-play.",
                rule_id="ncaa.eligibility.pay-for-play",
            )
        ],
    )


def test_compliance_node_auto_proceeds_below_threshold_for_an_adult(monkeypatch):
    store = _FakeStore({"ageTier": "18-24", "inputRef": {"dealValueMinorUnits": 10000}})
    monkeypatch.setattr(engine, "_store", store)
    monkeypatch.setattr(engine, "_llm", SimpleNamespace(review_compliance=lambda **_: []))
    monkeypatch.setattr(engine, "_policy_store", SimpleNamespace(autonomy_policy=_policy()))

    result = engine._compliance_agent_node(
        {
            "tenant_id": "org-1",
            "execution_id": "exec-1",
            "brief": _brief(),
            "captions": [_clean_caption()],
        }
    )

    assert result["gate_decision"] == "auto_proceed"
    assert result["status"] == ExecutionStatus.APPROVED
    assert result["reviewer_id"] == "system:autonomy-gate"
    assert (
        "set_status",
        ExecutionStatus.APPROVED,
        (ExecutionStatus.PENDING_APPROVAL,),
    ) in store.calls
    payload = next(call[1] for call in store.calls if call[0] == "record_gate_decision")
    assert payload["decision"] == "auto_proceed"
    assert payload["valueMinorUnits"] == 10000
    assert payload["thresholdMinorUnits"] == 25000


def test_compliance_node_requires_a_human_for_a_minor_at_any_value(monkeypatch):
    store = _FakeStore({"ageTier": "8-12", "inputRef": {"dealValueMinorUnits": 100}})
    monkeypatch.setattr(engine, "_store", store)
    monkeypatch.setattr(engine, "_llm", SimpleNamespace(review_compliance=lambda **_: []))
    monkeypatch.setattr(engine, "_policy_store", SimpleNamespace(autonomy_policy=_policy()))

    result = engine._compliance_agent_node(
        {
            "tenant_id": "org-1",
            "execution_id": "exec-1",
            "brief": _brief(),
            "captions": [_clean_caption()],
        }
    )

    assert result["gate_decision"] == "human_required"
    assert result["status"] == ExecutionStatus.PENDING_APPROVAL
    assert result["reviewer_id"] is None
    assert not any(call[0] == "set_status" for call in store.calls)
    payload = next(call[1] for call in store.calls if call[0] == "record_gate_decision")
    assert payload["reason"] == "age_tier_restricted"


def test_compliance_node_requires_a_human_when_the_value_is_unknown(monkeypatch):
    store = _FakeStore({"ageTier": "18-24", "inputRef": {"dealId": None}})
    monkeypatch.setattr(engine, "_store", store)
    monkeypatch.setattr(engine, "_llm", SimpleNamespace(review_compliance=lambda **_: []))
    monkeypatch.setattr(engine, "_policy_store", SimpleNamespace(autonomy_policy=_policy()))

    result = engine._compliance_agent_node(
        {
            "tenant_id": "org-1",
            "execution_id": "exec-1",
            "brief": _brief(),
            "captions": [_clean_caption()],
        }
    )

    assert result["gate_decision"] == "human_required"
    payload = next(call[1] for call in store.calls if call[0] == "record_gate_decision")
    assert payload["reason"] == "value_unavailable"


def test_compliance_node_injects_disclosure_before_persisting(monkeypatch):
    store = _FakeStore({"ageTier": "18-24", "inputRef": {"dealValueMinorUnits": 10000}})
    monkeypatch.setattr(engine, "_store", store)
    monkeypatch.setattr(engine, "_llm", SimpleNamespace(review_compliance=lambda **_: []))
    monkeypatch.setattr(engine, "_policy_store", SimpleNamespace(autonomy_policy=_policy()))
    caption = CaptionVariant(
        id="v1",
        platform="instagram",
        text="Game day prep starts with hydration.",
        hashtags=["#ApexNutrition"],
    )

    result = engine._compliance_agent_node(
        {
            "tenant_id": "org-1",
            "execution_id": "exec-1",
            "brief": _brief(),
            "captions": [caption],
        }
    )

    assert result["captions"][0].text.startswith("#ad #sponsored ")
    persisted = next(call[1] for call in store.calls if call[0] == "persist_pending_approval")
    assert persisted[3][0]["text"].startswith("#ad #sponsored ")
    assert result["compliance"].mutations[0].rule_id == "ftc.disclosure.required"


def test_route_after_compliance_skips_hitl_only_for_autonomous_publishable_runs():
    clean = ComplianceReport(score=1.0)
    blocked = _blocked_report()
    assert (
        engine._route_after_compliance({"compliance": clean, "gate_decision": "auto_proceed"})
        == "publisher_agent_node"
    )
    assert (
        engine._route_after_compliance({"compliance": clean, "gate_decision": "human_required"})
        == "hitl_node"
    )
    assert (
        engine._route_after_compliance({"compliance": blocked, "gate_decision": "auto_proceed"})
        == "hitl_node"
    )


def test_route_after_review_never_routes_a_blocked_artifact_to_publish():
    clean = ComplianceReport(score=1.0)
    blocked = _blocked_report()
    assert (
        engine._route_after_review(
            {"compliance": clean, "decision": ApprovalDecision.APPROVED}
        )
        == "publisher_agent_node"
    )
    assert (
        engine._route_after_review(
            {"compliance": blocked, "decision": ApprovalDecision.APPROVED}
        )
        == "content_agent_node"
    )
    assert (
        engine._route_after_review(
            {"compliance": clean, "decision": ApprovalDecision.REVISION_REQUESTED}
        )
        == "content_agent_node"
    )


def test_publisher_node_refuses_a_blocked_artifact_without_publishing(monkeypatch):
    published: list[dict] = []
    monkeypatch.setattr(
        engine,
        "_publisher",
        SimpleNamespace(
            publish=lambda **kwargs: published.append(kwargs) or "https://publish.example/x"
        ),
    )
    state = {
        "tenant_id": "org-1",
        "execution_id": "exec-1",
        "brief": _brief(),
        "captions": [_clean_caption()],
        "compliance": _blocked_report(),
    }

    with pytest.raises(ComplianceBlockedError):
        engine._publisher_agent_node(state)

    assert published == []
