from __future__ import annotations

import pytest

from agent_engine import llm
from agent_engine.llm import LLMGatewayError, OmniRouteClient


def build_client(**overrides) -> OmniRouteClient:
    options = {
        "base_url": "https://gateway.example/v1",
        "api_key": "gateway-token",
        "deepseek_model": "deepseek-chat",
        "zai_model": "glm-4-plus",
        "timeout": 30.0,
    }
    options.update(overrides)
    return OmniRouteClient(**options)


def test_client_defers_http_client_creation(monkeypatch):
    created: list[dict] = []

    class DummyClient:
        def __init__(self, **kwargs):
            created.append(kwargs)

        def post(self, *args, **kwargs):
            raise AssertionError("post should not run")

        def close(self):
            return None

    monkeypatch.setattr(llm.httpx, "Client", DummyClient)

    client = build_client()
    assert client._client is None

    first = client._http()
    second = client._http()

    assert first is second
    assert len(created) == 1
    assert created[0]["base_url"] == "https://gateway.example/v1"
    assert created[0]["timeout"] == 30.0
    assert created[0]["headers"]["Authorization"] == "Bearer gateway-token"
    assert created[0]["trust_env"] is False


def test_http_transport_pins_ipv4_and_retries(monkeypatch):
    transports: list[dict] = []

    class DummyTransport:
        def __init__(self, **kwargs):
            transports.append(kwargs)

    class DummyClient:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

        def post(self, *args, **kwargs):
            raise AssertionError("post should not run")

        def close(self):
            return None

    monkeypatch.setattr(llm.httpx, "HTTPTransport", DummyTransport)
    monkeypatch.setattr(llm.httpx, "Client", DummyClient)

    client = build_client()
    client._http()

    assert transports == [{"local_address": "0.0.0.0", "retries": 2}]


def test_close_releases_client_and_allows_rebuild(monkeypatch):
    state = {"closed": 0}

    class DummyClient:
        def __init__(self, **kwargs):
            pass

        def post(self, *args, **kwargs):
            raise AssertionError("post should not run")

        def close(self):
            state["closed"] += 1

    monkeypatch.setattr(llm.httpx, "Client", DummyClient)

    client = build_client()
    client._http()
    client.close()

    assert client._client is None
    assert state["closed"] == 1

    client.close()
    assert state["closed"] == 1


def test_unconfigured_client_rejects_before_opening_a_connection(monkeypatch):
    class ExplodingClient:
        def __init__(self, **kwargs):
            raise AssertionError("no HTTP client should be created")

    monkeypatch.setattr(llm.httpx, "Client", ExplodingClient)

    client = build_client(api_key="YOUR_OMNIROUTE_API_KEY")

    with pytest.raises(LLMGatewayError, match="not configured"):
        client._chat(
            model="deepseek-chat",
            system="s",
            user="u",
            temperature=0.0,
            max_tokens=16,
            json_object=False,
        )

    assert client._client is None
