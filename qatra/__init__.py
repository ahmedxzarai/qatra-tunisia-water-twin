"""QATRA Tunisia Water Twin — educational synthetic scenario model.

Built from public aggregate open data (FAO AQUASTAT, World Bank, and the
Direction generale des barrages statement of 23 Dec 2026 via press). Regional indices are illustrative relative indices,
not official governorate statistics.
"""
from .data import REGION_IDS, get_region, list_regions, load_data, national_stats, sources
from .household import household_saver, restriction_risk
from .irrigation import CROP_KC, METHOD_EFFICIENCY, SOIL_FACTOR, irrigation_advice
from .model import (
    MODEL_LABEL,
    RANGES,
    WEIGHTS,
    ScenarioInput,
    ScenarioResult,
    clamp,
    region_risk,
    reserve_projection_months,
    risk_band,
    run_scenario,
)
from .platform import (
    AVAILABILITY_BUDGET_MM_WEEK,
    RUNOFF_COEFFICIENTS,
    bill_estimator,
    crop_choice,
    crop_economics,
    hotel_plan,
    hotel_plan_ranked,
    household_plan,
    leak_check,
    municipality_plan,
    rainwater_harvesting,
    region_priority_ranking,
    school_audit,
    school_plan,
    today_decision,
    weather_irrigation_advice,
)

__version__ = "2.1.0"

__all__ = [
    "REGION_IDS", "get_region", "list_regions", "load_data", "national_stats",
    "sources", "household_saver", "restriction_risk", "CROP_KC",
    "METHOD_EFFICIENCY", "SOIL_FACTOR", "irrigation_advice", "MODEL_LABEL",
    "RANGES", "WEIGHTS", "ScenarioInput", "ScenarioResult", "clamp",
    "region_risk", "reserve_projection_months", "risk_band", "run_scenario",
    "AVAILABILITY_BUDGET_MM_WEEK", "RUNOFF_COEFFICIENTS",
    "bill_estimator", "crop_choice", "crop_economics", "hotel_plan",
    "hotel_plan_ranked", "household_plan",
    "leak_check", "municipality_plan", "rainwater_harvesting",
    "region_priority_ranking", "school_audit", "school_plan",
    "today_decision", "weather_irrigation_advice",
    "__version__",
]
