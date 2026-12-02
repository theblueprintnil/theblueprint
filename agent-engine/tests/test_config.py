from __future__ import annotations

from agent_engine.config import Settings, normalize_dsn


def test_normalize_dsn_strips_prisma_only_params():
    dsn = "postgresql://app_agent.ref:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require"
    assert normalize_dsn(dsn) == (
        "postgresql://app_agent.ref:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require"
    )


def test_normalize_dsn_drops_schema_and_connection_limit():
    dsn = "postgresql://u:pw@h:6543/db?schema=public&connection_limit=5&pgbouncer=true"
    assert normalize_dsn(dsn) == "postgresql://u:pw@h:6543/db"


def test_normalize_dsn_keeps_libpq_params_and_credentials():
    dsn = "postgresql://u:p%40ss@h:5432/db?sslmode=verify-full&connect_timeout=10"
    assert normalize_dsn(dsn) == dsn


def test_normalize_dsn_leaves_non_url_and_empty_values_alone():
    assert normalize_dsn(None) is None
    assert normalize_dsn("") == ""
    assert normalize_dsn("host=localhost dbname=x") == "host=localhost dbname=x"


def test_settings_strips_non_libpq_params_from_both_dsns():
    settings = Settings(
        database_url="postgresql://admin:pw@h:5432/db?pgbouncer=true&schema=public",
        agent_database_url="postgresql://app_agent:pw@h:6543/db?pgbouncer=true",
    )
    assert settings.database_url == "postgresql://admin:pw@h:5432/db"
    assert settings.agent_database_url == "postgresql://app_agent:pw@h:6543/db"
