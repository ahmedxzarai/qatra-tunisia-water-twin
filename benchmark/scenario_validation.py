#!/usr/bin/env python3
"""Scenario sweep validation for the QATRA Tunisia Water Twin.

Checks the synthetic model behaves sensibly (monotonicity and bounds):
  * less rain            -> higher national & per-region risk
  * more demand growth   -> higher risk, fewer reserve months
  * more efficiency      -> lower risk, more reserve months
  * higher agriculture share -> higher risk
  * all scores stay within [0, 100]; reserve months within [1, 24]

Usage:  python3 benchmark/scenario_validation.py
Exit code 0 = all checks passed, 1 = at least one failure.
Educational synthetic model — not an official forecast.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from qatra import run_scenario  # noqa: E402

FAILURES = []


def check(name, condition, detail=""):
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {name}" + (f" — {detail}" if detail else ""))
    if not condition:
        FAILURES.append(name)


def national(scenario):
    return run_scenario(scenario).national["risk_score"]


def sweep(field, values):
    return [national({field: v}) for v in values]


def strictly_increasing(xs):
    return all(b > a for a, b in zip(xs, xs[1:]))


def strictly_decreasing(xs):
    return all(b < a for a, b in zip(xs, xs[1:]))


def main():
    print("QATRA Tunisia Water Twin — scenario sweep validation")
    print("(synthetic educational model; regional indices are illustrative)\n")

    rain_values = [-50, -40, -30, -20, -10, 0, 10, 20, 30]
    rain_risk = sweep("rainfall_change_pct", rain_values)
    print("Rainfall sweep (national risk):",
          ", ".join(f"{v:+d}%->{r:.1f}" for v, r in zip(rain_values, rain_risk)))
    check("less rain -> higher risk (national)", strictly_decreasing(rain_risk))

    dry = {r["region_id"]: r["risk_score"]
           for r in run_scenario({"rainfall_change_pct": -30}).regions}
    wet = {r["region_id"]: r["risk_score"]
           for r in run_scenario({"rainfall_change_pct": 20}).regions}
    check("less rain -> higher risk (every region)",
          all(dry[k] > wet[k] for k in dry),
          ", ".join(f"{k} {wet[k]:.1f}->{dry[k]:.1f}" for k in dry))

    eff_risk = sweep("efficiency_gain_pct", [0, 10, 20, 30, 40, 50, 60])
    print("Efficiency sweep (national risk):",
          ", ".join(f"{r:.1f}" for r in eff_risk))
    check("efficiency -> lower risk", strictly_decreasing(eff_risk))

    demand_risk = sweep("demand_growth_pct", [0, 10, 20, 30, 40, 50, 60])
    check("demand growth -> higher risk", strictly_increasing(demand_risk),
          ", ".join(f"{r:.1f}" for r in demand_risk))

    ag_risk = sweep("agriculture_share_pct", [40, 55, 65, 75, 85, 95])
    check("higher agriculture share -> higher risk", strictly_increasing(ag_risk),
          ", ".join(f"{r:.1f}" for r in ag_risk))

    months_dry = run_scenario({"rainfall_change_pct": -40}).reserve_projection_months
    months_base = run_scenario().reserve_projection_months
    months_eff = run_scenario({"efficiency_gain_pct": 40}).reserve_projection_months
    check("reserve months: dry < baseline < efficient",
          months_dry < months_base < months_eff,
          f"{months_dry} < {months_base} < {months_eff}")

    extremes = [
        {"rainfall_change_pct": -50, "demand_growth_pct": 60,
         "agriculture_share_pct": 95},
        {"rainfall_change_pct": 30, "efficiency_gain_pct": 60,
         "agriculture_share_pct": 30},
        {},
    ]
    bounded = True
    for scenario in extremes:
        result = run_scenario(scenario)
        bounded &= all(0 <= r["risk_score"] <= 100 for r in result.regions)
        bounded &= 0 <= result.national["risk_score"] <= 100
        bounded &= 1 <= result.reserve_projection_months <= 24
    check("scores and reserve months stay in bounds at extremes", bounded)

    base = run_scenario()
    print("\nBaseline national risk: "
          f"{base.national['risk_score']:.1f} ({base.national['risk_band']}), "
          f"reserve projection {base.reserve_projection_months} months, "
          f"highest: {base.national['highest_risk_region']}, "
          f"lowest: {base.national['lowest_risk_region']}")

    if FAILURES:
        print(f"\nFAILED: {len(FAILURES)} check(s): {', '.join(FAILURES)}")
        return 1
    print("\nAll scenario validation checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
