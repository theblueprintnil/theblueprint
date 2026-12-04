from __future__ import annotations

from contextlib import contextmanager
from types import SimpleNamespace

from langgraph.types import Command
from psycopg.rows import dict_row

from agent_engine import agents_workflow as engine
from agent_engine.schemas import (
    ApprovalDecision,
    ExecutionStatus,
    HumanReviewInput,
    NILBrief,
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
