"""QATRA platform v2 — practical calculators for every audience.

Farmers, households, schools, municipalities and hotels each get a small,
transparent calculator. Every formula is stated in the docstring and in
docs/METHODOLOGY.md, and the dashboard JavaScript mirrors these formulas
exactly, so what a visitor moves on screen is what Python computes.

EDUCATIONAL ESTIMATES ONLY: inputs are user-entered or clearly-labelled
illustrative indices; outputs are planning aids, not official statistics,
agronomic prescriptions, bills or forecasts.
"""
from __future__ import annotations

import math

from .data import get_region
from .irrigation import CROP_KC, climate_factor
from .model import clamp, run_scenario

# Weekly irrigation water budget (mm/week) by declared availability.
AVAILABILITY_BUDGET_MM_WEEK = {"low": 18.0, "medium": 28.0, "high": 40.0}

# Runoff coefficients: fraction of rainfall that can actually be collected.
RUNOFF_COEFFICIENTS = {"roof": 0.85, "paved": 0.70, "land": 0.35}

BASE_ET0_MM_PER_WEEK = 35.0   # ~5 mm/day reference evapotranspiration
DRIP_EFFICIENCY = 0.90        # drip irrigation, loam soil (factor 1.00)
DROP_ML = 0.25                # assumed volume of one dripping drop
LEAKING_TAP_LITRES_PER_DAY = 30.0  # same assumption as household saver
PEOPLE_EQUIVALENT_LITRES_PER_DAY = 100.0  # labelled assumption, see below


def _number(name, value, low, high, *, low_open=False):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a number, got {value!r}")
    value = float(value)
    if not math.isfinite(value):
        raise ValueError(f"{name} must be finite, got {value!r}")
    if low_open:
        if not (low < value <= high):
            raise ValueError(
                f"{name}={value} is outside the valid range ({low}, {high}]")
    elif not (low <= value <= high):
        raise ValueError(
            f"{name}={value} is outside the valid range [{low}, {high}]")
    return value


def _whole(name, value, low, high):
    value = _number(name, value, low, high)
    if value != int(value):
        raise ValueError(f"{name} must be a whole number, got {value}")
    return int(value)


def _choice(name, value, options):
    if not isinstance(value, str) or value not in options:
        raise ValueError(
            f"{name} must be one of: {', '.join(sorted(options))}; got {value!r}")
    return value


# --------------------------------------------------------------------------
# Farmers
# --------------------------------------------------------------------------

def crop_choice(region_id, availability, area_ha=1.0):
    """Rank crops for a region against a weekly water budget.

    Budget (mm/week): low 18, medium 28, high 40.
    Per crop: need = 35 * kc * climate_factor(region) / 0.90
    (drip irrigation on loam), and
    suitability = clamp(100 - 3*max(0, need-budget) - 5*kc
                        + (supply_index-50)*0.1, 0, 100), rounded to 1 dp.
    Verdict: fits (need <= budget), tight (need <= 1.25*budget), else over.
    m3/week = need * area_ha * 10  (1 mm over 1 ha = 10 m3).
    """
    region = get_region(region_id)  # raises ValueError for unknown ids
    _choice("availability", availability, AVAILABILITY_BUDGET_MM_WEEK)
    area = _number("area_ha", area_ha, 0, 10000, low_open=True)
    budget = AVAILABILITY_BUDGET_MM_WEEK[availability]
    factor = climate_factor(region)

    ranked = []
    for crop, kc in CROP_KC.items():
        need = BASE_ET0_MM_PER_WEEK * kc * factor / DRIP_EFFICIENCY
        suitability = round(clamp(
            100 - 3 * max(0.0, need - budget) - 5 * kc
            + (region["supply_index"] - 50) * 0.1), 1)
        if need <= budget:
            verdict = "fits"
        elif need <= 1.25 * budget:
            verdict = "tight"
        else:
            verdict = "over"
        ranked.append({
            "crop": crop,
            "crop_id": crop,
            "kc": kc,
            "need_mm_week": round(need, 2),
            "suitability": suitability,
            "verdict": verdict,
            "m3_week": round(need * area * 10.0, 2),
            "m3_per_week": round(need * area * 10.0, 2),
        })
    ranked.sort(key=lambda r: (-r["suitability"], r["need_mm_week"], r["crop"]))

    return {
        "region_id": region["id"],
        "region": region["id"],
        "region_name_en": region["name_en"],
        "availability": availability,
        "budget_mm_week": budget,
        "budget": budget,
        "area_ha": area,
        "climate_factor": factor,
        "supply_index": region["supply_index"],
        "ranked": ranked,
        "recommended": ranked[0]["crop"],
        "assumptions": "Drip irrigation on loam; FAO-style crop coefficients; "
                       "illustrative regional supply index.",
        "model_label": "Educational estimate — check soil, weather and crop "
                       "stage locally before planting.",
    }


# --------------------------------------------------------------------------
# Households
# --------------------------------------------------------------------------

def rainwater_harvesting(area_m2, rainfall_mm_year, surface="roof",
                         daily_need_litres=200):
    """Rainwater that could be collected from a surface in a year.

    m3/year = area_m2 * rainfall_mm_year / 1000 * runoff_coefficient
    (roof 0.85, paved 0.70, land 0.35). Tank suggestion covers up to
    30 days of the stated daily need, capped by what actually falls,
    with a 0.5 m3 minimum whenever anything can be collected.
    """
    area = _number("area_m2", area_m2, 0, 100000)
    rainfall = _number("rainfall_mm_year", rainfall_mm_year, 0, 3000)
    _choice("surface", surface, RUNOFF_COEFFICIENTS)
    daily_need = _number("daily_need_litres", daily_need_litres, 0, 100000,
                         low_open=True)
    coeff = RUNOFF_COEFFICIENTS[surface]

    m3_year = area * rainfall / 1000.0 * coeff
    litres_year = m3_year * 1000.0
    tank = round(min(m3_year, daily_need * 30.0 / 1000.0), 2)
    if m3_year > 0:
        tank = max(0.5, tank)

    return {
        "area_m2": area,
        "rainfall_mm_year": rainfall,
        "surface": surface,
        "runoff_coefficient": coeff,
        "coeff": coeff,
        "daily_need_litres": daily_need,
        "m3_year": round(m3_year, 2),
        "m3_per_year": round(m3_year, 2),
        "litres_year": round(litres_year, 2),
        "litres_per_year": round(litres_year, 2),
        "days_of_supply": round(litres_year / daily_need, 2),
        "tank_suggestion_m3": tank,
        "model_label": "Educational estimate — actual yield depends on roof "
                       "material, gutters, first-flush losses and rainfall "
                       "timing. Not drinking water without treatment.",
    }


def leak_check(meter_start_m3=None, meter_end_m3=None, hours=8,
               drips_per_minute=0):
    """Estimate a leak from an overnight meter reading or a drip count.

    Meter: litres/day = (end-start) * 1000 * 24 / hours.
    Drips: litres/day = drips_per_minute * 0.36
    (0.25 ml/drop * 60 min * 24 h / 1000).
    The meter figure wins when it is positive; otherwise drips are used.
    Severity (L/day): none <1, small <10, serious <50, major >=50.
    """
    hours = _number("hours", hours, 0, 24 * 30, low_open=True)
    drips = _number("drips_per_minute", drips_per_minute, 0, 10000)
    if (meter_start_m3 is None) != (meter_end_m3 is None):
        raise ValueError("meter_start_m3 and meter_end_m3 must be given together")

    meter_litres_day = 0.0
    if meter_start_m3 is not None:
        start = _number("meter_start_m3", meter_start_m3, 0, 1e9)
        end = _number("meter_end_m3", meter_end_m3, 0, 1e9)
        if end < start:
            raise ValueError(
                f"meter_end_m3 ({end}) must be >= meter_start_m3 ({start})")
        meter_litres_day = (end - start) * 1000.0 * 24.0 / hours

    drip_litres_day = drips * 0.36
    total = meter_litres_day if meter_litres_day > 0 else drip_litres_day
    method = "meter" if meter_litres_day > 0 else ("drips" if total > 0 else "none")

    if total < 1:
        severity = "none"
    elif total < 10:
        severity = "small"
    elif total < 50:
        severity = "serious"
    else:
        severity = "major"

    return {
        "method": method,
        "hours": hours,
        "drips_per_minute": drips,
        "meter_litres_day": round(meter_litres_day, 2),
        "drip_litres_day": round(drip_litres_day, 2),
        "total_litres_day": round(total, 2),
        "litres_per_day": round(total, 2),
        "monthly_m3": round(total * 30.0 / 1000.0, 2),
        "yearly_m3": round(total * 365.0 / 1000.0, 2),
        "monthly_litres": round(total * 30.0, 2),
        "yearly_litres": round(total * 365.0, 2),
        "severity": severity,
        "model_label": "Educational estimate — close every tap before the "
                       "meter test; a moving meter with everything closed "
                       "means water is going somewhere.",
    }


def bill_estimator(monthly_m3, tariff_tnd_per_m3, saving_pct=20, people=4):
    """What a saving percentage is worth at a user-entered tariff.

    The tariff is entered by the user from their own bill; QATRA does not
    publish or claim an official tariff.
    """
    monthly = _number("monthly_m3", monthly_m3, 0, 10000)
    tariff = _number("tariff_tnd_per_m3", tariff_tnd_per_m3, 0, 1000)
    saving = _number("saving_pct", saving_pct, 0, 100)
    people = _whole("people", people, 1, 50)

    saved_m3 = monthly * saving / 100.0
    money_month = saved_m3 * tariff
    return {
        "monthly_m3": monthly,
        "tariff_tnd_per_m3": tariff,
        "saving_pct": saving,
        "people": people,
        "saved_m3": round(saved_m3, 2),
        "new_monthly_m3": round(monthly - saved_m3, 2),
        "current_cost_tnd_month": round(monthly * tariff, 2),
        "new_cost_tnd_month": round((monthly - saved_m3) * tariff, 2),
        "money_saved_tnd_month": round(money_month, 2),
        "money_saved_tnd_year": round(money_month * 12.0, 2),
        "litres_per_person_day": round(monthly * 1000.0 / (people * 30.0), 2),
        "note": "Tariff is user-entered from your own bill — not an official "
                "tariff. Fixed fees and tariff tiers are not modelled.",
        "model_label": "Educational estimate based on a user-entered tariff.",
    }


def school_audit(students, school_days_year=190, litres_per_student_day=25,
                 target_litres_per_student_day=15, leaking_taps=0):
    """A friendly water audit a real school can run with its own numbers.

    leak_litres_day = leaking_taps * 30
    m3_year_now     = (students * litres_per_student_day
                       + leak_litres_day) * school_days_year / 1000
    m3_year_target  = students * target_litres_per_student_day
                      * school_days_year / 1000
    The target assumes leaking taps are repaired, so the saving combines
    everyday efficiency with fixing what drips. The point is practical:
    know your number, set a target together, watch it improve.
    """
    students = _whole("students", students, 1, 100000)
    days = _whole("school_days_year", school_days_year, 1, 365)
    litres = _number("litres_per_student_day", litres_per_student_day, 0, 500)
    target = _number("target_litres_per_student_day",
                     target_litres_per_student_day, 0, 500)
    taps = _whole("leaking_taps", leaking_taps, 0, 1000)

    leak_litres_day = taps * LEAKING_TAP_LITRES_PER_DAY
    daily_now = students * litres + leak_litres_day
    m3_now = daily_now * days / 1000.0
    m3_target = students * target * days / 1000.0
    m3_saved = m3_now - m3_target

    tips = []
    if taps:
        tips.append(f"Repairing {taps} leaking tap(s) saves about "
                    f"{leak_litres_day:.0f} litres every school day.")
    tips.append("Read the meter together once a month and chart the result "
                "where students can see their progress.")
    tips.append("Efficient taps and dual-flush toilets make the target "
                "easier without changing school life.")

    return {
        "students": students,
        "school_days_year": days,
        "litres_per_student_day": litres,
        "target_litres_per_student_day": target,
        "leaking_taps": taps,
        "leak_litres_day": round(leak_litres_day, 2),
        "m3_year_now": round(m3_now, 2),
        "m3_year_target": round(m3_target, 2),
        "m3_year_saved": round(m3_saved, 2),
        "m3_saved_year": round(m3_saved, 2),
        "saving_pct": round(m3_saved / m3_now * 100.0, 2) if m3_now else 0.0,
        "litres_per_student_day_effective": round(daily_now / students, 2),
        "tips": tips,
        "assumption": "Target assumes leaking taps are repaired; each "
                      "leaking tap is estimated at 30 litres/day.",
        "model_label": "Educational planning estimate from the school's own "
                       "figures — a starting point for a real audit.",
    }


# --------------------------------------------------------------------------
# Municipalities and regions
# --------------------------------------------------------------------------

def municipality_plan(population, supply_m3_year, leak_pct,
                      leak_reduction_pct, efficiency_pct):
    """What leak reduction plus efficiency could save a municipality.

    leak_saved       = supply * leak_pct/100 * leak_reduction_pct/100
    delivered        = supply * (1 - leak_pct/100)
    efficiency_saved = delivered * efficiency_pct/100
    people_equivalent assumes 100 L/person/day (labelled assumption).
    """
    population = _whole("population", population, 1, 20_000_000)
    supply = _number("supply_m3_year", supply_m3_year, 0, 1e12)
    leak = _number("leak_pct", leak_pct, 0, 100)
    leak_reduction = _number("leak_reduction_pct", leak_reduction_pct, 0, 100)
    efficiency = _number("efficiency_pct", efficiency_pct, 0, 100)

    leak_saved = supply * leak / 100.0 * leak_reduction / 100.0
    delivered = supply * (1.0 - leak / 100.0)
    efficiency_saved = delivered * efficiency / 100.0
    total_saved = leak_saved + efficiency_saved

    return {
        "population": population,
        "supply_m3_year": supply,
        "leak_pct": leak,
        "leak_reduction_pct": leak_reduction,
        "efficiency_pct": efficiency,
        "delivered_m3_year": round(delivered, 2),
        "leak_saved_m3_year": round(leak_saved, 2),
        "leak_saved": round(leak_saved, 2),
        "efficiency_saved_m3_year": round(efficiency_saved, 2),
        "efficiency_saved": round(efficiency_saved, 2),
        "total_saved_m3_year": round(total_saved, 2),
        "total_saved": round(total_saved, 2),
        "pct_of_supply": round(total_saved / supply * 100.0, 2) if supply else 0.0,
        "people_equivalent": round(
            total_saved * 1000.0 / (PEOPLE_EQUIVALENT_LITRES_PER_DAY * 365.0), 2),
        "litres_per_person_day_supply": round(
            supply * 1000.0 / (population * 365.0), 2),
        "assumption": "people_equivalent assumes 100 litres/person/day.",
        "model_label": "Educational planning estimate from user-entered "
                       "figures — not an engineering design.",
    }


def region_priority_ranking(scenario=None):
    """Regions ranked by illustrative scenario risk, highest first.

    Uses qatra.model.run_scenario; indices are illustrative relative
    indices, not official governorate statistics.
    """
    result = run_scenario(scenario)  # validates the scenario
    ordered = sorted(result.regions,
                     key=lambda r: (-r["risk_score"], r["region_id"]))
    return [{
        "rank": rank,
        "region_id": r["region_id"],
        "name_en": r["name_en"],
        "name_fr": r["name_fr"],
        "name_ar": r["name_ar"],
        "risk_score": r["risk_score"],
        "risk_band": r["risk_band"],
        "indices_are_illustrative": True,
    } for rank, r in enumerate(ordered, start=1)]


# --------------------------------------------------------------------------
# Hotels and tourism
# --------------------------------------------------------------------------

def hotel_plan(rooms, occupancy_pct, guests_per_room,
               litres_per_guest_night, target_litres_per_guest_night):
    """Hotel water use now vs at a per-guest-night target.

    guest_nights_year = rooms * 365 * occupancy_pct/100 * guests_per_room
    m3/year = guest_nights_year * litres_per_guest_night / 1000
    """
    rooms = _whole("rooms", rooms, 1, 10000)
    occupancy = _number("occupancy_pct", occupancy_pct, 0, 100)
    guests = _number("guests_per_room", guests_per_room, 0, 10, low_open=True)
    litres_now = _number("litres_per_guest_night", litres_per_guest_night, 0, 5000)
    litres_target = _number("target_litres_per_guest_night",
                            target_litres_per_guest_night, 0, 5000)

    guest_nights = rooms * 365.0 * occupancy / 100.0 * guests
    m3_now = guest_nights * litres_now / 1000.0
    m3_target = guest_nights * litres_target / 1000.0
    m3_saved = m3_now - m3_target

    return {
        "rooms": rooms,
        "occupancy_pct": occupancy,
        "guests_per_room": guests,
        "litres_per_guest_night": litres_now,
        "target_litres_per_guest_night": litres_target,
        "guest_nights_year": round(guest_nights, 2),
        "m3_year_now": round(m3_now, 2),
        "m3_year_target": round(m3_target, 2),
        "m3_year_saved": round(m3_saved, 2),
        "m3_saved_year": round(m3_saved, 2),
        "saving_pct": round(m3_saved / m3_now * 100.0, 2) if m3_now else 0.0,
        "litres_per_occupied_room_night": round(litres_now * guests, 2),
        "target_litres_per_occupied_room_night": round(litres_target * guests, 2),
        "model_label": "Educational planning estimate — meter laundry, pools "
                       "and gardens separately for a real audit.",
    }
