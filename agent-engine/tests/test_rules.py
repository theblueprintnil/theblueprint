import pytest

from agent_engine.rules import (
    DISCLOSURE_INJECTION,
    RULE_DISCLOSURE_REQUIRED,
    RULE_NCAA_PAY_FOR_PLAY,
    ComplianceBlockedError,
    compliance_audit,
    evaluate_deterministic,
    mutate_captions,
)
from agent_engine.schemas import (
    CaptionVariant,
    ComplianceFlag,
    NILBrief,
    RiskType,
    Severity,
)


def _brief(**overrides) -> NILBrief:
    values = {
        "tenant_id": "org-demo",
        "athlete_id": "athlete-1",
        "athlete_name": "Jordan Carter",
        "brand": "Apex Nutrition",
        "campaign_title": "Apex Electrolyte Launch",
        "content_goal": "Announce the partnership.",
        "platforms": ["instagram"],
        "exclusivity_terms": ["gatorade", "powerade"],
    }
    values.update(overrides)
    return NILBrief(**values)


def _caption(
    text: str,
    *,
    platform: str = "instagram",
    hashtags: list[str] | None = None,
    caption_id: str = "v1",
) -> CaptionVariant:
    return CaptionVariant(
        id=caption_id,
        platform=platform,
        text=text,
        hashtags=hashtags or ["#ApexNutrition"],
    )


class _SilentLLM:
    def __init__(self, flags: list[ComplianceFlag] | None = None) -> None:
        self.flags = flags or []
        self.seen_captions: list[CaptionVariant] = []

    def review_compliance(self, *, brief: NILBrief, captions: list[CaptionVariant]):
        self.seen_captions = list(captions)
        return list(self.flags)


def test_clean_caption_has_no_flags_and_full_score():
    caption = _caption(
        "#ad Game day prep starts with hydration. Fueling up with Apex Electrolyte all season.",
    )
    report, mutated = compliance_audit(_brief(), [caption])
    assert report.score == 1.0
    assert report.flags == []
    assert report.mutations == []
    assert mutated[0].text == caption.text


def test_deterministic_evaluator_flags_missing_disclosure_without_mutating():
    caption = _caption("Game day prep starts with hydration.")
    report = evaluate_deterministic(_brief(), [caption])
    assert report.score < 1.0
    assert any(
        flag.risk_type == RiskType.FTC_DISCLOSURE
        and flag.severity == Severity.HIGH
        and flag.rule_id == RULE_DISCLOSURE_REQUIRED
        for flag in report.flags
    )
    assert caption.text == "Game day prep starts with hydration."


def test_missing_disclosure_is_injected_and_recorded_before_advisory_review():
    caption = _caption("Game day prep starts with hydration.")
    llm = _SilentLLM()
    report, mutated = compliance_audit(_brief(), [caption], llm=llm)

    assert mutated[0].text == f"{DISCLOSURE_INJECTION} Game day prep starts with hydration."
    assert caption.text == "Game day prep starts with hydration."
    assert len(report.mutations) == 1
    assert report.mutations[0].rule_id == RULE_DISCLOSURE_REQUIRED
    assert report.mutations[0].caption_id == "v1"
    assert report.flags == []
    assert report.publishable() is True
    assert llm.seen_captions[0].text.startswith(DISCLOSURE_INJECTION)


def test_mutate_captions_leaves_compliant_captions_untouched():
    caption = _caption("#ad Game day prep starts with hydration.")
    mutated, mutations = mutate_captions(_brief(), [caption])
    assert mutations == []
    assert mutated[0].text == caption.text


def test_brand_exclusivity_term_is_flagged():
    caption = _caption("#ad I always reach for Gatorade on the sideline.")
    report, _ = compliance_audit(_brief(), [caption])
    assert any(
        flag.risk_type == RiskType.BRAND_EXCLUSIVITY and flag.severity == Severity.HIGH
        for flag in report.flags
    )
    assert report.publishable() is False


def test_compensation_language_is_flagged_low():
    caption = _caption("#ad This campaign pays me $500 per post.")
    report, _ = compliance_audit(_brief(), [caption])
    assert any(
        flag.risk_type == RiskType.STATE_LAW and flag.severity == Severity.LOW
        for flag in report.flags
    )


def test_recruiting_language_is_flagged_critical_and_blocks_publication():
    caption = _caption("#ad Come play with us — pay-for-play is the best part.")
    report, _ = compliance_audit(_brief(), [caption])
    assert any(
        flag.risk_type == RiskType.NCAA_ELIGIBILITY
        and flag.severity == Severity.CRITICAL
        and flag.rule_id == RULE_NCAA_PAY_FOR_PLAY
        for flag in report.flags
    )
    assert report.publishable() is False
    assert [flag.rule_id for flag in report.blocking_flags()] == [RULE_NCAA_PAY_FOR_PLAY]
    with pytest.raises(ComplianceBlockedError) as excinfo:
        raise ComplianceBlockedError(report)
    assert RULE_NCAA_PAY_FOR_PLAY in str(excinfo.value)


def test_advisory_review_cannot_clear_a_deterministic_finding():
    caption = _caption("#ad Come play with us — pay-for-play is the best part.")
    report, _ = compliance_audit(_brief(), [caption], llm=_SilentLLM())
    assert report.publishable() is False
    assert any(flag.rule_id == RULE_NCAA_PAY_FOR_PLAY for flag in report.flags)


def test_advisory_review_can_add_findings():
    caption = _caption("#ad Game day prep starts with hydration.")
    advisory = ComplianceFlag(
        risk_type=RiskType.PLATFORM_POLICY,
        severity=Severity.MEDIUM,
        flag_message="v1: advisory risk",
        recommended_edit="Reword.",
        rule_id="platform.advisory",
    )
    report, _ = compliance_audit(_brief(), [caption], llm=_SilentLLM([advisory]))
    assert any(flag.rule_id == "platform.advisory" for flag in report.flags)
    assert report.publishable() is True


def test_report_carries_the_policy_snapshot_id():
    caption = _caption("#ad Game day prep starts with hydration.")
    report, _ = compliance_audit(_brief(), [caption])
    assert report.policy_snapshot_id == "ncaa-nil-v1-2026"


def test_score_stays_within_bounds_with_many_flags():
    hashtags = [f"#tag{i}" for i in range(25)]
    first = _caption(
        "Recruiting incentive: guaranteed salary for promoting Gatorade in exchange for "
        "$1,000 per post with fifty hashtags ",
        hashtags=hashtags,
        caption_id="v1",
    )
    second = _caption("This one has no disclosure either.", caption_id="v2")
    report, mutated = compliance_audit(_brief(), [first, second])
    assert 0.0 <= report.score <= 1.0
    assert report.publishable() is False
    assert mutated[1].text.startswith(DISCLOSURE_INJECTION)


def test_aggregate_flags_are_deduplicated():
    captions = [
        _caption("#ad Gatorade keeps me going.", caption_id="v1"),
        _caption("#ad Water is fine but Gatorade wins.", caption_id="v2"),
    ]
    report, _ = compliance_audit(_brief(), captions)
    messages = [flag.flag_message for flag in report.flags]
    assert len(messages) == len(set(messages))
