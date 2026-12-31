"""Household water saver — educational estimates in litres/day.

Assumptions (documented so users can sanity-check them):
  base use (drinking, cooking, toilet, washing) 45 L/person/day now,
  38 L/person/day with efficient fixtures;
  shower 72 L now (8 min x 9 L/min), 42 L optimised (6 min x 7 L/min);
  laundry 50 L/load now, 35 L/load efficient;
  garden 4 L/m2/day now, 2.5 L/m2/day with drip + mulch;
  an unfixed leak wastes ~30 L/day, 0 once repaired.
"""
from __future__ import annotations

from .model import ScenarioInput, risk_band, run_scenario

ASSUMPTIONS = {
    "base_litres_per_person_day": 45,
    "base_litres_per_person_day_optimised": 38,
    "shower_litres": 72,
    "shower_litres_optimised": 42,
    "laundry_litres_per_load": 50,
    "laundry_litres_per_load_optimised": 35,
    "garden_litres_per_m2_day": 4.0,
    "garden_litres_per_m2_day_optimised": 2.5,
    "leak_litres_per_day": 30,
}


def _number(name, value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a number, got {value!r}")
    if not (low <= float(value) <= high):
        raise ValueError(f"{name}={value} is outside the valid range [{low}, {high}]")
    return float(value)


def restriction_risk(scenario=None, risk_score=None):
    """Restriction-risk band from a scenario dict / ScenarioInput / score."""
    if risk_score is not None:
        return risk_band(risk_score)
    if scenario is None:
        return risk_band(run_scenario().national["risk_score"])
    if isinstance(scenario, (int, float)) and not isinstance(scenario, bool):
        return risk_band(scenario)
    ScenarioInput.from_dict(scenario)  # validates
    return risk_band(run_scenario(scenario).national["risk_score"])


def household_saver(people, showers_per_day=1, laundry_loads_per_week=3,
                    garden_area_m2=0, has_leak=False, scenario=None):
    """Estimate current vs optimised household use.

    ``garden_area_m2`` may also be True/False (True assumes a 20 m2 garden)
    for simple UIs. ``scenario`` (dict/ScenarioInput/score) sets the
    restriction-risk band; baseline is used when omitted.
    """
    people = _number("people", people, 1, 50)
    if people != int(people):
        raise ValueError(f"people must be a whole number, got {people}")
    showers = _number("showers_per_day", showers_per_day, 0, 30)
    laundry = _number("laundry_loads_per_week", laundry_loads_per_week, 0, 50)
    if isinstance(garden_area_m2, bool):
        garden = 20.0 if garden_area_m2 else 0.0
    else:
        garden = _number("garden_area_m2", garden_area_m2, 0, 5000)
    if not isinstance(has_leak, bool):
        raise ValueError(f"has_leak must be True or False, got {has_leak!r}")

    a = ASSUMPTIONS
    now = (people * a["base_litres_per_person_day"]
           + showers * a["shower_litres"]
           + laundry * a["laundry_litres_per_load"] / 7.0
           + garden * a["garden_litres_per_m2_day"]
           + (a["leak_litres_per_day"] if has_leak else 0))
    optimised = (people * a["base_litres_per_person_day_optimised"]
                 + showers * a["shower_litres_optimised"]
                 + laundry * a["laundry_litres_per_load_optimised"] / 7.0
                 + garden * a["garden_litres_per_m2_day_optimised"])
    saving = now - optimised
    saving_pct = saving / now * 100.0 if now else 0.0
    band = restriction_risk(scenario)

    tips = []
    if has_leak:
        tips.append("Fix the leak first — about 30 litres a day, every day, "
                    "until it is repaired.")
    if showers:
        tips.append("Shorter showers with an efficient showerhead are usually "
                    "the biggest single saving.")
    if laundry:
        tips.append("Run the washing machine only with full loads.")
    if garden:
        tips.append("Water the garden early or late, mulch, and consider drip "
                    "lines instead of a hose.")
    tips.append("Efficient taps and dual-flush toilets cut everyday use "
                "without changing habits.")
    if band in ("high", "severe"):
        tips.append("Restriction risk is high in this scenario — keep a small "
                    "drinking-water reserve and follow local guidance.")

    return {
        "people": int(people),
        "litres_per_day_now": round(now, 2),
        "litres_per_day_optimised": round(optimised, 2),
        "litres_saved_per_day": round(saving, 2),
        "saving_pct": round(saving_pct, 2),
        "litres_per_person_day_now": round(now / people, 2),
        "restriction_risk": band,
        "tips": tips,
        "assumptions": dict(ASSUMPTIONS),
        "model_label": "Educational estimate — actual use varies by home and habits",
    }
