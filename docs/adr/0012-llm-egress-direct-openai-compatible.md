# ADR-0012 — LLM egress goes direct to an OpenAI-compatible provider

- **Status**: Accepted
- **Date**: 2026-12-07
- **Deciders**: agent-platform owner (single-maintainer project)
- **Affects**: `agent-engine/agent_engine/llm.py`, `agent-engine/agent_engine/config.py`, `agent-engine/.env` / `.env.example`, Vercel project `my-nil-agent-engine` environment variables

## Context

`agent-engine` reaches its language models through `OmniRouteClient`
(`agent-engine/agent_engine/llm.py`), a thin `httpx` wrapper over an
OpenAI-compatible `POST {base_url}/chat/completions`. It was written against a
tunnelled aggregator (`gateway.ngrok.ai`, later a Tailscale host) and is
addressed entirely by two config keys, `OMNIROUTE_BASE_URL` and
`OMNIROUTE_API_KEY`.

That gateway is no longer usable. Independently of the engine's code path it
returns `HTTP 402 {"code":"credit_check_failed","ngrok_error_code":"ERR_NGROK_27206"}`
from the workstation, and the Vercel worker fails to dial it at all with
`LLMGatewayError: OmniRoute request failed: [Errno 16]`. Three candidate causes
were eliminated by separate production deploys — address family (transport
pinned to IPv4), client lifetime (client now built lazily), and ambient proxy
variables (`trust_env=False`). `psycopg` opens TCP to the Supabase pooler from
the same worker process, so general egress works and the failure is specific to
that destination. Full isolation record in `plan.md` (2026-12-04).

Smoke execution `a5e6c1a1-20d7-4f5e-b937-0c0bcbc352fc` is parked at `FAILED`
because the worker cannot complete the generation node, so the
`PENDING_APPROVAL` -> approve -> publish path has never run end to end.

The client's shape constrains the fix. `OmniRouteClient.__init__` stores exactly
one `base_url` and one `api_key`, and `_chat` sends one of two model names
(`_deepseek_model` for generation, `_zai_model` for compliance review). Routing
the two slots to different providers is not possible without changing the class.
`_RATE_CARDS` already prices `deepseek-chat` at DeepSeek's list rates
(`0.27` / `1.10` USD per 1M tokens), which is what `estimate_cost` writes into
the execution record.

## Decision

Point `OMNIROUTE_BASE_URL` / `OMNIROUTE_API_KEY` at a funded, directly-reachable
OpenAI-compatible provider — DeepSeek direct, `https://api.deepseek.com/v1` —
and serve both model slots from that one provider. No engine code change is
required for the switch; only configuration moves.

Mechanical detail:

- `OMNIROUTE_BASE_URL=https://api.deepseek.com/v1`. `OmniRouteClient` applies
  `rstrip("/")`, and `httpx` normalises the trailing slash on `base_url`, so
  `post("/chat/completions")` joins to `.../v1/chat/completions` whether or not
  the operator keeps a trailing slash. The `/v1` segment is mandatory; the
  historical failure mode was a base URL without it.
- `OMNIROUTE_DEEPSEEK_MODEL=deepseek-chat` (already the default) serves
  generation.
- `OMNIROUTE_ZAI_MODEL=deepseek-chat` serves compliance review, because the
  single-provider constraint above leaves no alternative. The variable name is
  historical and does not imply a Z.ai endpoint.
- Neither slot may use `deepseek-reasoner`: `_chat` always sends
  `response_format: {"type": "json_object"}` and a `temperature`, and that model
  rejects both.
- `OMNIROUTE_API_KEY` holds a DeepSeek key. It is a secret: never committed,
  never echoed to logs or ticket text.
- Both values must be set on Vercel for **Production and Preview**
  (`my-nil-agent-engine`), then the deployment re-created, before
  `GET /ready` is trusted.

## Consequences

### Positive

- Removes the dependency on a tunnelled, unfunded aggregator that is both
  billing-blocked and unreachable from Vercel's egress.
- The smoke path can finally reach `PENDING_APPROVAL` and exercise approval and
  publishing.
- `estimate_cost` stays accurate: `deepseek-chat` is already in `_RATE_CARDS` at
  DeepSeek list rates, so cost reporting needs no change.
- Reversible through configuration alone — no migration, no schema change.

### Negative / accepted trade-offs

- **One provider for two roles.** Generation and compliance review run on the
  same model, so a blind spot in `deepseek-chat` — a compliance-relevant
  phrasing it consistently misses — appears in both the drafting and the
  auditing pass with no second model to catch it. Mitigated, not solved, by
  `agent_engine/rules.py`, which applies deterministic FTC / NCAA /
  brand-exclusivity checks before any LLM review, and by the human approval
  gate. Acceptable for a smoke run; revisit when a second provider is funded.
- The config key names (`OMNIROUTE_*`, `OMNIROUTE_ZAI_MODEL`) no longer describe
  what they hold. Accepted to avoid a rename across `.env`, Vercel, docs, and
  tests mid-incident.
- `httpx.HTTPTransport(local_address="0.0.0.0", retries=2)` retries a failed
  connect. Against a metered provider a retry after a partial success can bill
  a duplicate completion. Accepted: `api.deepseek.com` publishes A records, so
  the IPv4 pin is a no-op, and `retries` applies to connect failures rather than
  completed requests.
- DeepSeek's `json_object` mode is not contractually identical to other
  vendors'. `_extract_json_payload` already tolerates fenced or prefixed JSON,
  but a model that returns prose despite the flag would surface as
  `LLMGatewayError: Model response contained malformed JSON.`

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Keep the ngrok/Tailscale aggregator and fund it | Billing-blocked (`ERR_NGROK_27206`), and the Vercel connect failure (`[Errno 16]`) survived three remediation deploys, so payment alone does not establish reachability. |
| Self-host OmniRoute and tunnel it | Re-introduces the dependency that is failing, adds an operational surface the project cannot staff, and leaves the Vercel egress question unresolved. |
| Refactor `OmniRouteClient` into a per-slot provider/credential map | Correct long-term, but the change touches the class, config, tests, and every deployment gate. Blocked on the same live probe this ADR unblocks; do it once a second provider is funded. |
| Make `deepseek-reasoner` the review model for independence | Rejects `response_format` and `temperature`, which `_chat` always sends — it would fail on every compliance call. |

## Swap point

`agent-engine/agent_engine/llm.py` — specifically `OmniRouteClient.__init__` /
`_http()` for the endpoint and credential, and `_chat()` for the wire contract.
Callers (`generate_captions`, `review_compliance`) know nothing about the
provider. Re-pointing egress, changing the model, or splitting the two slots
each requires editing only this module plus the four `OMNIROUTE_*` config keys
in `agent_engine/config.py`. Both `OMNIROUTE_*` and legacy `OMNI_ROUTE_*`
spellings resolve through `AliasChoices`, so an environment can be migrated
without downtime.

## References

- `agent-engine/agent_engine/llm.py` — `OmniRouteClient`, `_chat`, `_RATE_CARDS`, `estimate_cost`
- `agent-engine/agent_engine/config.py` — the five `OMNIROUTE_*` / `OMNI_ROUTE_*` settings and their `AliasChoices`
- `agent-engine/probe_llm.py` — pre-deploy probe that proves `json_object` support for the configured model without dispatching a task
- `agent-engine/agent_engine/rules.py` — deterministic compliance checks that run before the LLM reviewer
- `plan.md` (2026-12-04) — the ngrok isolation record that motivated this decision
- `agent-engine/.env.example` — the documented configuration contract
- ADR-0010 — launch plan and budget (function duration ceilings)
