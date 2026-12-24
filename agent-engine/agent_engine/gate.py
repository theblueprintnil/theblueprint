from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Literal

DEFAULT_AUTONOMY_THRESHOLD_MINOR_UNITS = 25000

AUTO_PROCEED = "auto_proceed"
HUMAN_REQUIRED = "human_required"
AUTO_APPROVER_ID = "system:autonomy-gate"

MINOR_UNITS_PER_MAJOR = 100

GateOutcome = Literal["auto_proceed", "human_required"]

_TIER_ALIASES = {
    "8-12": "8-12",
    "youth": "8-12",
    "restricted": "8-12",
    "13-17": "13-17",
    "junior": "13-17",
    "18-24": "18-24",
    "senior": "18-24",
}


def normalize_age_tier(age_tier: str | None) -> str | None:
    if age_tier is None:
        return None
    key = str(age_tier).strip().lower().replace("\u2013", "-").replace("\u2014", "-")
    return _TIER_ALIASES.get(key)


@dataclass(frozen=True)
class GateDecision:
    decision: GateOutcome
    reason: str
    threshold_minor_units: int
    value_minor_units: int | None
    age_tier: str | None
    kill_switch: bool

    def to_payload(self) -> dict[str, object]:
        return {
            "decision": self.decision,
            "reason": self.reason,
            "thresholdMinorUnits": self.threshold_minor_units,
            "valueMinorUnits": self.value_minor_units,
            "ageTier": self.age_tier,
            "killSwitch": self.kill_switch,
        }


def to_minor_units(amount: float | int | str) -> int:
    try:
        decimal_amount = Decimal(str(amount))
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Amount {amount!r} is not a number.") from exc
    if not decimal_amount.is_finite():
        raise ValueError(f"Amount {amount!r} is not finite.")
    scaled = (decimal_amount * MINOR_UNITS_PER_MAJOR).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    return int(scaled)


def resolve_threshold(threshold_minor_units: int | None) -> int:
    if isinstance(threshold_minor_units, bool) or not isinstance(threshold_minor_units, int):
        return DEFAULT_AUTONOMY_THRESHOLD_MINOR_UNITS
    if threshold_minor_units < 0:
        return DEFAULT_AUTONOMY_THRESHOLD_MINOR_UNITS
    return threshold_minor_units


def should_gate(
    *,
    age_tier: str | None,
    value_minor_units: int | None,
    threshold_minor_units: int | None = None,
    kill_switch: bool = False,
    compliance_publishable: bool = True,
) -> GateDecision:
    threshold = resolve_threshold(threshold_minor_units)
    tier = normalize_age_tier(age_tier)

    def decide(decision: GateOutcome, reason: str) -> GateDecision:
        return GateDecision(
            decision=decision,
            reason=reason,
            threshold_minor_units=threshold,
            value_minor_units=value_minor_units,
            age_tier=tier,
            kill_switch=kill_switch,
        )

    if tier == "8-12":
        return decide(HUMAN_REQUIRED, "age_tier_restricted")
    if tier == "13-17":
        return decide(HUMAN_REQUIRED, "age_tier_cosign_required")
    if tier != "18-24":
        return decide(HUMAN_REQUIRED, "age_tier_missing")
    if not compliance_publishable:
        return decide(HUMAN_REQUIRED, "compliance_blocked")
    if kill_switch:
        return decide(HUMAN_REQUIRED, "kill_switch")
    if value_minor_units is None:
        return decide(HUMAN_REQUIRED, "value_unavailable")
    if isinstance(value_minor_units, bool) or not isinstance(value_minor_units, int):
        return decide(HUMAN_REQUIRED, "value_invalid")
    if value_minor_units < 0:
        return decide(HUMAN_REQUIRED, "value_invalid")
    if value_minor_units >= threshold:
        return decide(HUMAN_REQUIRED, "at_or_above_threshold")
    return decide(AUTO_PROCEED, "below_threshold")
