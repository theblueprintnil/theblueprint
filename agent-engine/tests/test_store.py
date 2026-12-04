from __future__ import annotations

import os
from contextlib import contextmanager

import pytest

from agent_engine.schemas import ComplianceReport, ExecutionStatus
from agent_engine.store import AgentStateError, AuditActor, Store

ORG = "org-1"
GUC_SQL = "SELECT set_config('app.current_org_id', %s, true)"
EXECUTION_ROW = {
    "id": "exec-1",
    "organizationId": ORG,
    "athleteId": "athlete-1",
    "threadId": "thread-1",
    "status": "QUEUED",
    "a2aTaskId": "a2a-1",
    "depth": 0,
    "expiresAt": None,
}


class _Transaction:
    def __init__(self, connection: "_FakeConnection") -> None:
        self._connection = connection

    def __enter__(self) -> "_Transaction":
        self._connection.open_transactions += 1
        return self

    def __exit__(self, *exc: object) -> bool:
        self._connection.open_transactions -= 1
        return False


class _FakeCursor:
    def __init__(self, connection: "_FakeConnection") -> None:
        self._connection = connection
        self.rowcount = connection.pool.rowcount
        self._sql = ""

    def __enter__(self) -> "_FakeCursor":
        return self

    def __exit__(self, *exc: object) -> bool:
        return False

    def execute(self, query, params=None) -> "_FakeCursor":
        self._sql = self._connection.record(query, params)
        return self

    def fetchone(self):
        return self._connection.fetchone(self._sql)


class _FakeConnection:
    def __init__(self, pool: "FakePool") -> None:
        self.pool = pool
        self.open_transactions = 0

    def record(self, query, params) -> str:
        sql = query.as_string(None) if hasattr(query, "as_string") else str(query)
        self.pool.log.append((sql, params, self.open_transactions))
        return sql

    def fetchone(self, sql: str):
        if "RETURNING" in sql:
            return {"sequence": 1}
        if 'FROM "AgentTaskExecution"' in sql:
            return dict(self.pool.row) if self.pool.row is not None else None
        return None

    def execute(self, query, params=None) -> "_FakeCursor":
        cursor = _FakeCursor(self)
        cursor.execute(query, params)
        return cursor

    def cursor(self) -> "_FakeCursor":
        return _FakeCursor(self)

    def transaction(self) -> "_Transaction":
        return _Transaction(self)


class FakePool:
    def __init__(self) -> None:
        self.log: list[tuple[str, object, int]] = []
        self.opened = False
        self.rowcount = 1
        self.row: dict | None = None
        self.timeouts: list[float | None] = []

    def open(self) -> None:
        self.opened = True

    @contextmanager
    def connection(self, timeout=None):
        self.timeouts.append(timeout)
        yield _FakeConnection(self)


@pytest.fixture
def pool() -> FakePool:
    return FakePool()


@pytest.fixture
def store(pool) -> Store:
    instance = Store("postgresql://app_agent:pw@localhost:5432/blueprint")
    instance._pool = pool
    return instance


def _statements(pool: FakePool) -> list[str]:
    return [sql for sql, _, _ in pool.log]


def test_get_execution_sets_tenant_context_before_reading(store, pool):
    pool.row = EXECUTION_ROW
    row = store.get_execution(ORG, "exec-1")
    assert pool.opened is True
    assert pool.log[0] == (GUC_SQL, (ORG,), 1)
    assert 'FROM "AgentTaskExecution"' in pool.log[1][0]
    assert row["id"] == "exec-1"


def test_get_task_sets_tenant_context_before_reading(store, pool):
    pool.row = EXECUTION_ROW
    row = store.get_task(ORG, execution_id="exec-1")
    assert _statements(pool)[0] == GUC_SQL
    assert 'FROM "AgentTaskExecution"' in pool.log[1][0]
    assert row["a2aTaskId"] == "a2a-1"


def test_missing_row_is_none_not_an_error(store, pool):
    pool.row = None
    assert store.get_execution(ORG, "ghost") is None



def test_mark_failed_writes_ledger_and_audit_log_in_tenant_transaction(store, pool):
    store.mark_failed(ORG, "exec-1", "boom")
    statements = _statements(pool)
    assert statements[0] == GUC_SQL
    assert all(entry[2] == 1 for entry in pool.log)
    assert any(sql.startswith('UPDATE "AgentTaskExecution" SET "status" = %s') for sql in statements)
    assert any("pg_advisory_xact_lock" in sql for sql in statements)
    assert any(sql.startswith('INSERT INTO "A2AAuditEntry"') for sql in statements)
    assert any('"auditSequence" = %s' in sql for sql in statements)
    assert any(sql.startswith('INSERT INTO "AuditLog"') for sql in statements)


def _audit_log_insert(pool: FakePool) -> tuple[str, object]:
    return next((sql, params) for sql, params, _ in pool.log if sql.startswith('INSERT INTO "AuditLog"'))


def _cancel(store: Store) -> None:
    store.cancel_task(
        ORG,
        execution_id="exec-1",
        actor=AuditActor(actor_type="agent", actor_id="agent-1", actor_jti="jti-1"),
        reason="stale",
    )


@pytest.mark.parametrize(
    "operation",
    [
        lambda store: store.mark_failed(ORG, "exec-1", "boom"),
        lambda store: store.mark_published(ORG, "exec-1", "https://publish.example/x"),
        lambda store: store.persist_pending_approval(ORG, "exec-1", ComplianceReport(score=0.9), []),
        lambda store: store.expire_if_due(ORG, "exec-1"),
        _cancel,
    ],
    ids=["mark_failed", "mark_published", "persist_pending_approval", "expire_if_due", "cancel_task"],
)
def test_audit_log_insert_generates_id_in_sql(store, pool, operation):
    pool.row = EXECUTION_ROW
    operation(store)
    statement, params = _audit_log_insert(pool)
    assert statement.startswith('INSERT INTO "AuditLog" ("id", "action"')
    assert "VALUES (gen_random_uuid(), %s" in statement
    assert len(params) == 6


def test_persist_pending_approval_scopes_every_write(store, pool):
    store.persist_pending_approval(ORG, "exec-1", ComplianceReport(score=0.9), [{"id": "v1"}])
    statements = _statements(pool)
    assert statements[0] == GUC_SQL
    assert all(entry[2] == 1 for entry in pool.log)
    assert any(sql.startswith('UPDATE "AgentTaskExecution" SET "status" = %s') for sql in statements)
    assert any(sql.startswith('INSERT INTO "A2AAuditEntry"') for sql in statements)
    assert any(sql.startswith('INSERT INTO "AuditLog"') for sql in statements)


def test_mark_published_scopes_every_write(store, pool):
    store.mark_published(ORG, "exec-1", "https://publish.example/x")
    statements = _statements(pool)
    assert statements[0] == GUC_SQL
    assert all(entry[2] == 1 for entry in pool.log)
    assert any(sql.startswith('INSERT INTO "AuditLog"') for sql in statements)


def test_cancel_task_reads_and_writes_in_tenant_transactions(store, pool):
    pool.row = EXECUTION_ROW
    actor = AuditActor(
        actor_type="agent",
        actor_id="agent-1",
        actor_jti="jti-1",
        scopes=("a2a:task:execute",),
    )
    row = store.cancel_task(ORG, execution_id="exec-1", actor=actor, reason="stale")
    statements = _statements(pool)
    assert statements[0] == GUC_SQL
    assert any('"cancelledAt" = now()' in sql for sql in statements)
    assert any(sql.startswith('INSERT INTO "AuditLog"') for sql in statements)
    assert row["id"] == "exec-1"


def test_request_store_prefers_the_rls_bound_agent_dsn():
    from agent_engine.config import Settings

    store = Store.request_store(
        Settings(
            agent_database_url="postgresql://app_agent:pw@h:6543/db?pgbouncer=true",
            database_url="postgresql://blueprint_admin:pw@h:5432/db",
        )
    )
    assert "app_agent" in store._pool.conninfo
    assert "pgbouncer" not in store._pool.conninfo


DB_TESTS_ENABLED = bool(os.environ.get("ENGINE_DB_TESTS"))


@pytest.mark.skipif(
    not DB_TESTS_ENABLED, reason="set ENGINE_DB_TESTS=1 to run DB-backed store tests"
)
def test_app_agent_connection_resolves_tenant_context_under_rls():
    from agent_engine.config import get_settings

    store = Store.request_store(get_settings())
    assert "pgbouncer" not in store._pool.conninfo
    with store.org_transaction("rls-probe-org") as conn:
        row = conn.execute("select current_setting('app.current_org_id', true) as ctx").fetchone()
    assert row["ctx"] == "rls-probe-org"
    assert store.get_execution("rls-probe-org", "00000000-0000-0000-0000-000000000000") is None


@pytest.mark.skipif(
    not DB_TESTS_ENABLED, reason="set ENGINE_DB_TESTS=1 to run DB-backed store tests"
)
def test_audit_log_insert_satisfies_table_constraints_under_rls():
    import psycopg

    from agent_engine.config import get_settings

    settings = get_settings()
    with psycopg.connect(settings.database_url, connect_timeout=10.0) as conn:
        organization_id = conn.execute(
            'SELECT "id" FROM "Organization" ORDER BY "createdAt" LIMIT 1'
        ).fetchone()[0]
    store = Store.request_store(settings)
    store._ensure_pool_open()
    entity_id = "00000000-0000-0000-0000-000000000000"
    try:
        with store._pool.connection(timeout=10.0) as conn:
            with conn.transaction(force_rollback=True):
                conn.execute(
                    "SELECT set_config('app.current_org_id', %s, true)", (organization_id,)
                )
                store._audit(
                    conn,
                    organization_id=organization_id,
                    actor_id=None,
                    action="AGENT_EXECUTION_FAILED",
                    entity_id=entity_id,
                    details={"reason": "audit insert probe"},
                )
                row = conn.execute(
                    'SELECT "id" FROM "AuditLog" WHERE "organizationId" = %s AND "entityId" = %s',
                    (organization_id, entity_id),
                ).fetchone()
        assert row is not None
        assert row["id"]
    finally:
        store._pool.close()


def test_org_transaction_forwards_connection_timeout(store, pool):
    with store.org_transaction(ORG, timeout=5.0):
        pass
    assert pool.timeouts == [5.0]


def test_set_status_updates_inside_tenant_transaction(store, pool):
    store.set_status(ORG, "exec-1", ExecutionStatus.RUNNING, allowed=(ExecutionStatus.QUEUED,))
    assert pool.log[0] == (GUC_SQL, (ORG,), 1)
    update = pool.log[1]
    assert update[0].startswith('UPDATE "AgentTaskExecution" SET "status" = %s')
    assert update[2] == 1
    assert update[1][0] == ExecutionStatus.RUNNING.value
    assert ExecutionStatus.QUEUED.value in update[1]


def test_set_status_raises_when_policy_hides_the_row(store, pool):
    pool.rowcount = 0
    with pytest.raises(AgentStateError):
        store.set_status(ORG, "exec-1", ExecutionStatus.RUNNING)
    assert _statements(pool)[0] == GUC_SQL
