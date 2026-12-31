"""Irrigation advisor — FAO-style educational estimates.

Crop coefficients (Kc) are rounded, FAO-56-style mid-season values used
for teaching purposes. Results are estimates, not agronomic prescriptions;
local soil, weather and crop stage should always be checked on site.
"""
from __future__ import annotations

from .data import get_region
from .model import clamp

# FAO-style mid-season crop coefficients (educational, rounded).
CROP_KC = {
    "olive": 0.65,
    "tomato": 1.05,
    "wheat": 0.85,
    "citrus": 0.70,
    "date_palm": 0.95,
    "potato": 1.10,
}

# Application efficiency by method (fraction of water reaching the crop).
METHOD_EFFICIENCY = {"drip": 0.90, "sprinkler": 0.75, "flood": 0.55}

# Soil factor: sandy soils lose more to deep percolation; clay retains more.
SOIL_FACTOR = {"sandy": 1.15, "loam": 1.00, "clay": 0.90}
SOIL_BASE_DAYS = {"sandy": 4, "loam": 3, "clay": 2}  # watering days / week

BASE_ET0_MM_PER_WEEK = 35.0  # ~5 mm/day reference evapotranspiration

_WEEK_PATTERNS = {
    1: ["Monday"],
    2: ["Monday", "Thursday"],
    3: ["Monday", "Wednesday", "Friday"],
    4: ["Monday", "Tuesday", "Thursday", "Saturday"],
    5: ["Monday", "Tuesday", "Wednesday", "Friday", "Saturday"],
    6: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    7: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
}


def _choice(name, value, options):
    if not isinstance(value, str) or value not in options:
        raise ValueError(
            f"{name} must be one of: {', '.join(sorted(options))}; got {value!r}")
    return value


def climate_factor(region):
    """Drier regions (lower illustrative supply index) need more water."""
    return round(1.30 - region["supply_index"] / 200.0, 4)  # ~0.91 NW .. 1.19 South


def irrigation_advice(crop, soil, region, area_ha, method="drip"):
    """Estimate weekly irrigation need.

    Returns dict with mm/week (gross, i.e. water to apply), m3/week,
    schedule days, saving vs flood (%), and drought advice.
    1 mm over 1 ha = 10 m3.
    """
    _choice("crop", crop, CROP_KC)
    _choice("soil", soil, SOIL_FACTOR)
    _choice("method", method, METHOD_EFFICIENCY)
    if isinstance(area_ha, bool) or not isinstance(area_ha, (int, float)):
        raise ValueError(f"area_ha must be a number, got {area_ha!r}")
    if not (0 < float(area_ha) <= 10000):
        raise ValueError(f"area_ha={area_ha} is outside the valid range (0, 10000]")
    region_data = get_region(region) if isinstance(region, str) else region
    if not isinstance(region_data, dict) or "supply_index" not in region_data:
        raise ValueError(f"region must be a region id or region dict, got {region!r}")

    net_mm = (BASE_ET0_MM_PER_WEEK * CROP_KC[crop]
              * climate_factor(region_data) * SOIL_FACTOR[soil])
    gross_mm = net_mm / METHOD_EFFICIENCY[method]
    flood_mm = net_mm / METHOD_EFFICIENCY["flood"]
    saving_pct = 0.0 if method == "flood" else (flood_mm - gross_mm) / flood_mm * 100.0

    days = SOIL_BASE_DAYS[soil] + (1 if method == "drip" else -1 if method == "flood" else 0)
    days = int(clamp(days, 1, 7))

    advice = []
    if method == "flood":
        advice.append("Flood irrigation uses the most water here; drip typically "
                      "saves roughly a third or more versus flood in this model.")
    if soil == "sandy":
        advice.append("Sandy soil drains fast: water little and often, and mulch "
                      "to cut evaporation.")
    if soil == "clay":
        advice.append("Clay holds water: water less often but avoid waterlogging "
                      "and runoff on slopes.")
    if region_data.get("groundwater_stress", 0) >= 75:
        advice.append("Groundwater stress is high in this illustrative regional "
                      "index — check well levels, avoid over-pumping, and favour "
                      "drought-tolerant scheduling.")
    if region_data.get("supply_index", 100) <= 50:
        advice.append("Supply is tight in this illustrative regional index: "
                      "irrigate early morning or evening and prioritise critical "
                      "crop growth stages.")
    if crop in ("olive", "date_palm"):
        advice.append(f"{crop.replace('_', ' ').title()} tolerates deficit "
                      "irrigation better than thirsty vegetables; a modest "
                      "reduction outside critical stages can save water.")
    advice.append("Educational estimate only — confirm with local weather, soil "
                  "moisture and crop stage before irrigating.")

    return {
        "crop": crop,
        "soil": soil,
        "region_id": region_data.get("id"),
        "region_name_en": region_data.get("name_en"),
        "area_ha": float(area_ha),
        "method": method,
        "crop_coefficient_kc": CROP_KC[crop],
        "net_mm_per_week": round(net_mm, 2),
        "mm_per_week": round(gross_mm, 2),
        # Derived from the rounded mm/week so displayed figures reconcile.
        "m3_per_week": round(round(gross_mm, 2) * float(area_ha) * 10.0, 2),
        "mm_per_session": round(gross_mm / days, 2),
        "schedule_days_per_week": days,
        "schedule_days": list(_WEEK_PATTERNS[days]),
        "saving_vs_flood_pct": round(saving_pct, 2),
        "drought_advice": advice,
        "model_label": "Educational estimate using FAO-style crop coefficients",
    }
