from __future__ import annotations

from .llm import LLMGatewayError
from .schemas import (
    CaptionVariant,
    ComplianceFlag,
    ComplianceMutation,
    ComplianceReport,
    NILBrief,
    RiskType,
    Severity,
)

DISCLOSURE_MARKERS = (
    "#ad",
    "#sponsored",
    "#advertisement",
    "#paidpartnership",
    "#partner",
    "#affiliate",
)

DISCLOSURE_INJECTION = "#ad #sponsored"

RULE_DISCLOSURE_REQUIRED = "ftc.disclosure.required"
RULE_NCAA_PAY_FOR_PLAY = "ncaa.eligibility.pay-for-play"
RULE_NCAA_COMPENSATION = "ncaa.eligibility.compensation-language"
RULE_BRAND_EXCLUSIVITY = "brand.exclusivity.conflict"
RULE_STATE_LAW_COMPENSATION = "state-law.compensation-reference"
RULE_PLATFORM_HASHTAG_LIMIT = "platform.hashtag-limit"


class ComplianceBlockedError(RuntimeError):
    def __init__(self, report: ComplianceReport) -> None:
        summary = ", ".join(
            f"{flag.rule_id or flag.risk_type.value}:{flag.severity.value}"
            for flag in report.blocking_flags()
        )
        super().__init__(f"Publication blocked by compliance findings: {summary}")
        self.report = report

NCAA_CRITICAL_PHRASES = ("pay-for-play", "recruiting incentive", "recruiting inducement")

NCAA_HIGH_PHRASES = (
    "signing bonus",
    "guaranteed income",
    "guaranteed pay",
    "salary",
    "paid to play",
)

MAX_HASHTAGS = {"instagram": 20, "tiktok": 12, "x": 4}

_PENALTIES = {
    Severity.CRITICAL: 0.45,
    Severity.HIGH: 0.22,
    Severity.MEDIUM: 0.10,
    Severity.LOW: 0.04,
}


def _score_for(flags: list[ComplianceFlag]) -> float:
    penalty = sum(_PENALTIES[flag.severity] for flag in flags)
    return max(0.0, round(min(1.0, 1.0 - penalty), 2))


def _flag(
    severity: Severity,
    message: str,
    edit: str,
    *,
    risk_type: RiskType = RiskType.FTC_DISCLOSURE,
    rule_id: str = "",
) -> ComplianceFlag:
    return ComplianceFlag(
        risk_type=risk_type,
        severity=severity,
        flag_message=message,
        recommended_edit=edit,
        rule_id=rule_id,
    )


def _dedupe(flags: list[ComplianceFlag]) -> list[ComplianceFlag]:
    unique: list[ComplianceFlag] = []
    seen: set[tuple[str, str, str]] = set()
    for flag in flags:
        key = (flag.risk_type.value, flag.severity.value, flag.flag_message)
        if key in seen:
            continue
        seen.add(key)
        unique.append(flag)
    return unique


def _audit_caption(brief: NILBrief, caption: CaptionVariant) -> list[ComplianceFlag]:
    text = caption.text
    lowered = text.lower()
    flags: list[ComplianceFlag] = []

    if not any(marker in lowered for marker in DISCLOSURE_MARKERS):
        flags.append(
            _flag(
                Severity.HIGH,
                f"{caption.id}: caption has no #ad or #sponsored disclosure marker.",
                'Prepend "#ad" to the first line of the caption.',
                risk_type=RiskType.FTC_DISCLOSURE,
                rule_id=RULE_DISCLOSURE_REQUIRED,
            )
        )

    if any(term in lowered for term in NCAA_CRITICAL_PHRASES):
        flags.append(
            _flag(
                Severity.CRITICAL,
                f"{caption.id}: wording implies pay-for-play or recruiting compensation.",
                "Remove any recruiting-compensation or pay-for-play language before publishing.",
                risk_type=RiskType.NCAA_ELIGIBILITY,
                rule_id=RULE_NCAA_PAY_FOR_PLAY,
            )
        )
    elif any(term in lowered for term in NCAA_HIGH_PHRASES):
        flags.append(
            _flag(
                Severity.HIGH,
                f"{caption.id}: wording could be read as guaranteed or contract compensation.",
                "Reframe the sentence as a personal experience rather than an income claim.",
                risk_type=RiskType.NCAA_ELIGIBILITY,
                rule_id=RULE_NCAA_COMPENSATION,
            )
        )

    for term in brief.exclusivity_terms:
        cleaned = term.strip().lower()
        if cleaned and cleaned in lowered:
            flags.append(
                _flag(
                    Severity.HIGH,
                    f'{caption.id}: mentions "{term}" which conflicts with {brief.brand} exclusivity.',
                    f"Remove the competing term and use only approved {brief.brand} talking points.",
                    risk_type=RiskType.BRAND_EXCLUSIVITY,
                    rule_id=RULE_BRAND_EXCLUSIVITY,
                )
            )

    if "$" in text or "payout" in lowered:
        flags.append(
            _flag(
                Severity.LOW,
                f"{caption.id}: references compensation amounts or payout terms.",
                "Avoid publishing dollar amounts or payout language in social content.",
                risk_type=RiskType.STATE_LAW,
                rule_id=RULE_STATE_LAW_COMPENSATION,
            )
        )

    max_hashtags = MAX_HASHTAGS.get(caption.platform, 12)
    if len(caption.hashtags) > max_hashtags:
        flags.append(
            _flag(
                Severity.LOW,
                f"{caption.id}: {len(caption.hashtags)} hashtags exceeds the {caption.platform} guidance of {max_hashtags}.",
                f"Trim hashtags to at most {max_hashtags} for {caption.platform}.",
                risk_type=RiskType.PLATFORM_POLICY,
                rule_id=RULE_PLATFORM_HASHTAG_LIMIT,
            )
        )

    return flags


def evaluate_deterministic(
    brief: NILBrief, captions: list[CaptionVariant]
) -> ComplianceReport:
    flags: list[ComplianceFlag] = []
    for caption in captions:
        flags.extend(_audit_caption(brief, caption))
    unique = _dedupe(flags)
    return ComplianceReport(
        score=_score_for(unique),
        flags=unique,
        policy_snapshot_id=brief.policy_snapshot_id,
    )


def mutate_captions(
    brief: NILBrief, captions: list[CaptionVariant]
) -> tuple[list[CaptionVariant], list[ComplianceMutation]]:
    mutated: list[CaptionVariant] = []
    mutations: list[ComplianceMutation] = []
    for caption in captions:
        findings = _audit_caption(brief, caption)
        needs_disclosure = any(
            flag.rule_id == RULE_DISCLOSURE_REQUIRED for flag in findings
        )
        if not needs_disclosure:
            mutated.append(caption)
            continue
        new_text = f"{DISCLOSURE_INJECTION} {caption.text}".strip()
        mutations.append(
            ComplianceMutation(
                rule_id=RULE_DISCLOSURE_REQUIRED,
                caption_id=caption.id,
                description=f'Injected "{DISCLOSURE_INJECTION}" disclosure marker.',
            )
        )
        mutated.append(caption.model_copy(update={"text": new_text}))
    return mutated, mutations


def compliance_audit(
    brief: NILBrief,
    captions: list[CaptionVariant],
    llm=None,
) -> tuple[ComplianceReport, list[CaptionVariant]]:
    evaluate_deterministic(brief, captions)
    mutated, mutations = mutate_captions(brief, captions)
    flags = evaluate_deterministic(brief, mutated).flags

    if llm is not None:
        try:
            flags.extend(llm.review_compliance(brief=brief, captions=mutated))
        except LLMGatewayError:
            pass

    unique = _dedupe(flags)
    report = ComplianceReport(
        score=_score_for(unique),
        flags=unique,
        mutations=mutations,
        policy_snapshot_id=brief.policy_snapshot_id,
    )
    return report, mutated
