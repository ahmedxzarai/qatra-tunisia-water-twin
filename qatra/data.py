"""Data loading for QATRA Tunisia Water Twin.

National figures are public aggregate open data (see data/tunisia_water.json
for sources). Regional indices are ILLUSTRATIVE relative indices derived
from the broad north/centre/south rainfall gradient -- they are not
official governorate statistics.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "tunisia_water.json"

REGION_IDS = (
    "northwest",
    "greater_tunis",
    "cap_bon_northeast",
    "centre_west",
    "sahel",
    "south",
)

# Embedded fallback mirrors data/tunisia_water.json so the package also
# works if copied without the data/ directory.
_FALLBACK = {
    "metadata": {
        "model_label": "Synthetic scenario model — illustrative, educational estimates only",
        "region_indices_note": (
            "ILLUSTRATIVE relative indices (0-100) derived from the broad "
            "north/centre/south rainfall gradient. They are NOT official "
            "governorate statistics and must not be presented as such."
        ),
    },
    "national": {
        "renewable_water_m3_per_person_per_year": 378,
        "renewable_water_m3_per_person_per_year_approx_world_bank": 380,
        "absolute_scarcity_threshold_m3_per_person_per_year": 500,
        "total_renewable_water_km3": 4.62,
        "total_withdrawal_km3": 3.85,
        "agriculture_withdrawal_km3": 2.88,
        "agriculture_share_of_withdrawal_pct_approx": 75,
        "municipal_withdrawal_km3": 0.88,
        "industry_withdrawal_km3": 0.08,
        "average_rainfall_mm": 207,
        "water_stress_pct": 97.05,
        # Direction generale des barrages statement, 23 Dec 2026,
        # via Mosaique FM, reported by Espace Manager / BusinessNews.
        "dam_filling_pct_2026_12_23": 42.3,
        "dam_volume_million_m3_2026_12_23": 989.63,
        "north_dams_filling_pct_2026_12_23_approx": 50,
        "cap_bon_dams_filling_pct_2026_12_23": 57,
        "centre_dams_filling_pct_2026_12_23": 9.3,
    },
    "sources": [
        {"name": "FAO AQUASTAT (2023), CC-BY-4.0",
         "url": "https://data.apps.fao.org/aquastat"},
        {"name": "FAO AQUASTAT Tunisia factsheet",
         "url": "https://storage.googleapis.com/fao-aquastat.appspot.com/"
                "countries_regions/factsheets/summary_statistics/en/TUN-CF.pdf"},
        {"name": "World Bank press release (2026-09-22)",
         "url": "https://www.worldbank.org/en/news/press-release/2026/09/22/"
                "world-bank-stronger-water-management-could-unlock-growth-protect-jobs"},
        {"name": "Direction generale des barrages statement, 23 Dec 2026, "
                 "via Mosaique FM, reported by Espace Manager",
         "url": "https://espacemanager.com/barrages-tunisiens-un-taux-de-remplissage-de-423-leau-potable-garantie-pour-lete-2027/"},
    ],
    "regions": [
        {"id": "northwest", "name_en": "Northwest", "name_fr": "Nord-Ouest",
         "name_ar": "الشمال الغربي", "rainfall_mm": 650, "supply_index": 78,
         "demand_index": 55, "groundwater_stress": 35, "agriculture_share": 60,
         "population_pressure": 40, "reserve_index": 85,
         "indices_are_illustrative": True},
        {"id": "greater_tunis", "name_en": "Greater Tunis", "name_fr": "Grand Tunis",
         "name_ar": "تونس الكبرى", "rainfall_mm": 450, "supply_index": 60,
         "demand_index": 92, "groundwater_stress": 55, "agriculture_share": 25,
         "population_pressure": 95, "reserve_index": 65,
         "indices_are_illustrative": True},
        {"id": "cap_bon_northeast", "name_en": "Cap Bon & Northeast",
         "name_fr": "Cap Bon et Nord-Est", "name_ar": "الوطن القبلي والشمال الشرقي",
         "rainfall_mm": 550, "supply_index": 65, "demand_index": 70,
         "groundwater_stress": 70, "agriculture_share": 75,
         "population_pressure": 70, "reserve_index": 60,
         "indices_are_illustrative": True},
        {"id": "centre_west", "name_en": "Centre-West", "name_fr": "Centre-Ouest",
         "name_ar": "الوسط الغربي", "rainfall_mm": 300, "supply_index": 42,
         "demand_index": 60, "groundwater_stress": 75, "agriculture_share": 80,
         "population_pressure": 55, "reserve_index": 35,
         "indices_are_illustrative": True},
        {"id": "sahel", "name_en": "Sahel", "name_fr": "Sahel",
         "name_ar": "الساحل", "rainfall_mm": 350, "supply_index": 48,
         "demand_index": 78, "groundwater_stress": 80, "agriculture_share": 65,
         "population_pressure": 80, "reserve_index": 30,
         "indices_are_illustrative": True},
        {"id": "south", "name_en": "South", "name_fr": "Sud",
         "name_ar": "الجنوب", "rainfall_mm": 120, "supply_index": 22,
         "demand_index": 50, "groundwater_stress": 90, "agriculture_share": 55,
         "population_pressure": 45, "reserve_index": 12,
         "indices_are_illustrative": True},
    ],
}


def load_data(path=None):
    """Return the full dataset dict (deep copy, safe to mutate)."""
    p = Path(path) if path else _DATA_PATH
    if p.is_file():
        with p.open(encoding="utf-8") as fh:
            return json.load(fh)
    if path:
        raise FileNotFoundError(f"Data file not found: {p}")
    return copy.deepcopy(_FALLBACK)


def national_stats(path=None):
    return load_data(path)["national"]


def sources(path=None):
    return load_data(path).get("sources", [])


def list_regions(path=None):
    """All six regions, in north-to-south order (deep copies)."""
    return copy.deepcopy(load_data(path)["regions"])


def get_region(region_id, path=None):
    """One region by id; raises ValueError listing valid ids."""
    if not isinstance(region_id, str):
        raise ValueError(f"region must be a string id, got {type(region_id).__name__}")
    for region in list_regions(path):
        if region["id"] == region_id:
            return region
    raise ValueError(
        f"Unknown region {region_id!r}. Valid regions: {', '.join(REGION_IDS)}"
    )
