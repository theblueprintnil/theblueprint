from __future__ import annotations

import pytest

from agent_engine.gate import (
    AUTO_PROCEED,
    DEFAULT_AUTONOMY_THRESHOLD_MINOR_UNITS,
    HUMAN_REQUIRED,
    normalize_age_tier,
    resolve_threshold,
    should_gate,
    to_minor_units,
)


def test_platform_default_threshold_is_250_dollars_in_minor_units():
    assert DEFAULT_AUTONOMY_THRESHOLD_MINOR_UNITS == 25000
    decision = should_gate(age_tier="18-24", value_minor_units=1000)
    assert decision.threshold_minor_units == 25000


def test_missing_or_negative_threshold_resolves_to_the_platform_default():
    assert resolve_threshold(None) == 25000
    assert resolve_threshold(-1) == 25000
    assert resolve_threshold(0) == 0
    assert resolve_threshold(5000) == 5000


def test_comparison_is_strict_at_the_threshold():
    at_threshold = should_gate(age_tier="18-24", value_minor_units=25000)
    below = should_gate(age_tier="18-24", value_minor_units=24999)
    assert at_threshold.decision == HUMAN_REQUIRED
    assert at_threshold.reason == "at_or_above_threshold"
    assert below.decision == AUTO_PROCEED
    assert below.reason == "below_threshold"


def test_bounds_around_the_threshold_gate_at_and_above_only():
    one_below = should_gate(age_tier="18-24", value_minor_units=24999)
    at = should_gate(age_tier="18-24", value_minor_units=25000)
    one_above = should_gate(age_tier="18-24", value_minor_units=25001)
    assert one_below.decision == AUTO_PROCEED
    assert at.decision == HUMAN_REQUIRED
    assert one_above.decision == HUMAN_REQUIRED


def test_a_floating_point_value_never_decides_the_gate():
    decision = should_gate(age_tier="18-24", value_minor_units=249.99)
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == "value_invalid"


def test_per_tenant_threshold_override_is_honoured():
    decision = should_gate(
        age_tier="18-24",
        value_minor_units=10000,
        threshold_minor_units=10000,
    )
    assert decision.decision == HUMAN_REQUIRED
    assert decision.threshold_minor_units == 10000


def test_kill_switch_forces_the_human_gate_regardless_of_value():
    decision = should_gate(
        age_tier="18-24",
        value_minor_units=1,
        threshold_minor_units=25000,
        kill_switch=True,
    )
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == "kill_switch"
    assert decision.kill_switch is True


@pytest.mark.parametrize(
    ("age_tier", "reason"),
    [
        ("8-12", "age_tier_restricted"),
        ("13-17", "age_tier_cosign_required"),
        (None, "age_tier_missing"),
        ("unknown", "age_tier_missing"),
    ],
)
def test_age_tier_is_evaluated_before_value_and_never_widens_autonomy(age_tier, reason):
    decision = should_gate(age_tier=age_tier, value_minor_units=1)
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == reason


def test_missing_value_fails_closed():
    decision = should_gate(age_tier="18-24", value_minor_units=None)
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == "value_unavailable"


def test_negative_value_fails_closed():
    decision = should_gate(age_tier="18-24", value_minor_units=-250)
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == "value_invalid"


def test_compliance_block_forces_the_human_gate():
    decision = should_gate(
        age_tier="18-24",
        value_minor_units=1,
        compliance_publishable=False,
    )
    assert decision.decision == HUMAN_REQUIRED
    assert decision.reason == "compliance_blocked"


def test_decision_payload_records_threshold_value_and_decision():
    decision = should_gate(age_tier="18-24", value_minor_units=24999)
    assert decision.to_payload() == {
        "decision": "auto_proceed",
        "reason": "below_threshold",
        "thresholdMinorUnits": 25000,
        "valueMinorUnits": 24999,
        "ageTier": "18-24",
        "killSwitch": False,
    }


@pytest.mark.parametrize(
    ("amount", "expected"),
    [
        (250, 25000),
        (249.99, 24999),
        (1.005, 101),
        (0.1, 10),
        ("12.34", 1234),
    ],
)
def test_to_minor_units_rounds_half_up_exactly(amount, expected):
    assert to_minor_units(amount) == expected


def test_to_minor_units_rejects_non_finite_values():
    with pytest.raises(ValueError):
        to_minor_units(float("nan"))
    with pytest.raises(ValueError):
        to_minor_units("not-a-number")


@pytest.mark.parametrize(
    ("stored", "canonical"),
    [
        ("8-12", "8-12"),
        ("13-17", "13-17"),
        ("18-24", "18-24"),
        ("8\u201312", "8-12"),
        ("YOUTH", "8-12"),
        ("RESTRICTED", "8-12"),
        ("JUNIOR", "13-17"),
        ("SENIOR", "18-24"),
        (" senior ", "18-24"),
        (None, None),
        ("unknown", None),
    ],
)
def test_stored_age_tier_labels_normalize_to_canonical_tiers(stored, canonical):
    assert normalize_age_tier(stored) == canonical


def test_web_tier_labels_keep_the_gate_fail_closed():
    restricted = should_gate(age_tier="RESTRICTED", value_minor_units=1)
    youth = should_gate(age_tier="YOUTH", value_minor_units=1)
    junior = should_gate(age_tier="JUNIOR", value_minor_units=1)
    senior = should_gate(age_tier="SENIOR", value_minor_units=1)
    assert restricted.decision == HUMAN_REQUIRED
    assert youth.decision == HUMAN_REQUIRED
    assert junior.decision == HUMAN_REQUIRED
    assert senior.decision == AUTO_PROCEED
    assert senior.age_tier == "18-24"
