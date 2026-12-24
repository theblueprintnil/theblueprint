from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from psycopg.rows import dict_row

from .config import get_settings
from .gate import (
    AUTO_APPROVER_ID,
    AUTO_PROCEED,
    GateDecision,
    should_gate,
)
from .llm import OmniRouteClient
from .publisher import PublishGateway
from .rules import ComplianceBlockedError, compliance_audit
from .schemas import (
    ApprovalDecision,
    ComplianceReport,
    ExecutionStatus,
    HumanReviewInput,
    NILBrief,
    NILGraphState,
)
from .store import AgentStateError, Store

_settings = get_settings()
_store = Store.request_store(_settings)
_policy_store = Store.from_settings(_settings)
_llm = OmniRouteClient.from_settings(_settings)
_publisher = PublishGateway.from_settings(_settings)


def _content_agent_node(state: NILGraphState) -> dict:
    brief = state["brief"]
    previous = state.get("captions") or []
    feedback = state.get("reviewer_feedback")
    _store.set_status(
        state["tenant_id"],
        state["execution_id"],
        ExecutionStatus.RUNNING,
        allowed=(
            ExecutionStatus.QUEUED,
            ExecutionStatus.RUNNING,
            ExecutionStatus.REVISION_REQUESTED,
        ),
    )
    captions = _llm.generate_captions(brief=brief, previous=previous, feedback=feedback)
    return {
        "captions": captions,
        "compliance": None,
        "decision": None,
        "reviewer_id": None,
        "reviewer_feedback": None,
        "status": ExecutionStatus.RUNNING,
    }


def _evaluate_gate(state: NILGraphState, report: ComplianceReport) -> GateDecision:
    tenant_id = state["tenant_id"]
    execution_id = state["execution_id"]
    row = _store.get_execution(tenant_id, execution_id) or {}
    input_ref = row.get("inputRef")
    raw_value = input_ref.get("dealValueMinorUnits") if isinstance(input_ref, dict) else None
    value = raw_value if isinstance(raw_value, int) and not isinstance(raw_value, bool) else None
    raw_tier = row.get("ageTier")
    policy = _policy_store.autonomy_policy(tenant_id) or {}
    return should_gate(
        age_tier=str(raw_tier) if raw_tier is not None else None,
        value_minor_units=value,
        threshold_minor_units=policy.get("autonomyThresholdMinorUnits"),
        kill_switch=bool(policy.get("autonomyKillSwitch")),
        compliance_publishable=report.publishable(),
    )


def _compliance_agent_node(state: NILGraphState) -> dict:
    brief = state["brief"]
    captions = state["captions"]
    report, mutated = compliance_audit(brief, captions, llm=_llm)
    captions_payload = [caption.model_dump(mode="json", by_alias=True) for caption in mutated]
    _store.persist_pending_approval(
        state["tenant_id"],
        state["execution_id"],
        report,
        captions_payload,
    )
    gate = _evaluate_gate(state, report)
    _store.record_gate_decision(
        state["tenant_id"],
        state["execution_id"],
        payload=gate.to_payload(),
    )
    auto_proceed = gate.decision == AUTO_PROCEED and report.publishable()
    if auto_proceed:
        _store.set_status(
            state["tenant_id"],
            state["execution_id"],
            ExecutionStatus.APPROVED,
            allowed=(ExecutionStatus.PENDING_APPROVAL,),
        )
    return {
        "captions": mutated,
        "compliance": report,
        "gate_decision": gate.decision,
        "gate_threshold_minor_units": gate.threshold_minor_units,
        "gate_value_minor_units": gate.value_minor_units,
        "reviewer_id": AUTO_APPROVER_ID if auto_proceed else None,
        "status": ExecutionStatus.APPROVED if auto_proceed else ExecutionStatus.PENDING_APPROVAL,
    }


def _hitl_node(state: NILGraphState) -> dict:
    resume_value = interrupt(
        {
            "node": "hitl_node",
            "action": "review_before_publish",
            "executionId": state["execution_id"],
            "tenantId": state["tenant_id"],
            "threadId": state["thread_id"],
        }
    )
    review = HumanReviewInput.model_validate(resume_value)
    return {
        "decision": review.decision,
        "reviewer_id": review.reviewer_id,
        "reviewer_feedback": review.feedback,
    }


def _publisher_agent_node(state: NILGraphState) -> dict:
    brief = state["brief"]
    report = state.get("compliance")
    if report is not None and not report.publishable():
        raise ComplianceBlockedError(report)
    captions = state.get("captions") or []
    selected = next(
        (caption for caption in captions if caption.selected),
        captions[0] if captions else None,
    )
    if selected is None:
        raise AgentStateError("No caption is available to publish.")
    url = _publisher.publish(brief=brief, caption=selected)
    _store.mark_published(state["tenant_id"], state["execution_id"], url)
    return {"published_post_url": url, "status": ExecutionStatus.PUBLISHED}


def _route_after_compliance(state: NILGraphState) -> str:
    report = state.get("compliance")
    publishable = report is None or report.publishable()
    if state.get("gate_decision") == AUTO_PROCEED and publishable:
        return "publisher_agent_node"
    return "hitl_node"


def _route_after_review(state: NILGraphState) -> str:
    report = state.get("compliance")
    publishable = report is None or report.publishable()
    if state.get("decision") == ApprovalDecision.APPROVED and publishable:
        return "publisher_agent_node"
    return "content_agent_node"


@contextmanager
def _checkpointer() -> Iterator[PostgresSaver]:
    with psycopg.connect(
        _settings.database_url,
        autocommit=True,
        prepare_threshold=0,
        row_factory=dict_row,
    ) as connection:
        saver = PostgresSaver(connection)
        saver.setup()
        yield saver


def _build_graph(checkpointer: PostgresSaver):
    builder = StateGraph(NILGraphState)
    builder.add_node("content_agent_node", _content_agent_node)
    builder.add_node("compliance_agent_node", _compliance_agent_node)
    builder.add_node("hitl_node", _hitl_node)
    builder.add_node("publisher_agent_node", _publisher_agent_node)
    builder.add_edge(START, "content_agent_node")
    builder.add_edge("content_agent_node", "compliance_agent_node")
    builder.add_conditional_edges(
        "compliance_agent_node",
        _route_after_compliance,
        {
            "hitl_node": "hitl_node",
            "publisher_agent_node": "publisher_agent_node",
        },
    )
    builder.add_conditional_edges(
        "hitl_node",
        _route_after_review,
        {
            "content_agent_node": "content_agent_node",
            "publisher_agent_node": "publisher_agent_node",
        },
    )
    builder.add_edge("publisher_agent_node", END)
    return builder.compile(checkpointer=checkpointer)


def thread_config(thread_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id}}


def start_generation(
    *,
    organization_id: str,
    execution_id: str,
    thread_id: str,
    brief: NILBrief,
) -> dict:
    initial: NILGraphState = {
        "tenant_id": organization_id,
        "athlete_id": brief.athlete_id,
        "execution_id": execution_id,
        "thread_id": thread_id,
        "brief": brief,
        "captions": [],
        "status": ExecutionStatus.QUEUED,
    }
    with _checkpointer() as checkpointer:
        result = _build_graph(checkpointer).invoke(
            initial, config=thread_config(thread_id)
        )
    return _summarize(result)


def resume_generation(
    *,
    organization_id: str,
    execution_id: str,
    thread_id: str,
    review: HumanReviewInput,
) -> dict:
    expected = (
        ExecutionStatus.APPROVED
        if review.decision == ApprovalDecision.APPROVED
        else ExecutionStatus.REVISION_REQUESTED
    )
    _store.assert_review_target(organization_id, execution_id, expected)
    with _checkpointer() as checkpointer:
        result = _build_graph(checkpointer).invoke(
            Command(resume=review.model_dump(mode="json", by_alias=True)),
            config=thread_config(thread_id),
        )
    return _summarize(result)


def mark_failed(organization_id: str, execution_id: str, message: str) -> None:
    try:
        _store.mark_failed(organization_id, execution_id, message)
    except AgentStateError:
        pass


def _summarize(state: dict) -> dict:
    raw_status = state.get("status")
    if isinstance(raw_status, ExecutionStatus):
        status = raw_status.value
    elif raw_status is None:
        status = None
    else:
        status = str(raw_status)
    return {
        "executionId": state.get("execution_id"),
        "threadId": state.get("thread_id"),
        "tenantId": state.get("tenant_id"),
        "status": status,
        "awaitingApproval": status == ExecutionStatus.PENDING_APPROVAL.value,
        "publishedPostUrl": state.get("published_post_url"),
    }

