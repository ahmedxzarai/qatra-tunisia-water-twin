#!/usr/bin/env python3
"""Export dashboard-ready JSON for the QATRA Tunisia Water Twin.

Bundles national cited figures, sources, illustrative regions, a baseline
scenario, a few named what-if scenarios, and example advisor outputs.
Prints to stdout by default; use --output PATH to write a file instead.

    python3 scripts/export_dashboard_data.py
    python3 scripts/export_dashboard_data.py --output dashboard_data.json
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from qatra import (household_saver, irrigation_advice, list_regions,  # noqa: E402
                   load_data, run_scenario)

NAMED_SCENARIOS = {
    "baseline": {},
    "dry_year": {"rainfall_change_pct": -30, "demand_growth_pct": 10},
    "very_dry": {"rainfall_change_pct": -50, "demand_growth_pct": 25},
    "efficiency_push": {"rainfall_change_pct": -15, "efficiency_gain_pct": 35},
    "wet_and_efficient": {"rainfall_change_pct": 20, "efficiency_gain_pct": 25},
}


def build_payload():
    data = load_data()
    return {
        "model_label": data["metadata"]["model_label"],
        "region_indices_note": data["metadata"]["region_indices_note"],
        "national": data["national"],
        "sources": data["sources"],
        "regions": list_regions(),
        "scenarios": {name: run_scenario(s).to_dict()
                      for name, s in NAMED_SCENARIOS.items()},
        "examples": {
            "irrigation": irrigation_advice("olive", "loam", "cap_bon_northeast",
                                            area_ha=2, method="drip"),
            "household": household_saver(people=4, showers_per_day=4,
                                         laundry_loads_per_week=5,
                                         garden_area_m2=30, has_leak=False),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", help="Write JSON to this path instead of stdout")
    args = parser.parse_args()
    text = json.dumps(build_payload(), ensure_ascii=False, indent=2)
    if args.output:
        Path(args.output).write_text(text + "\n", encoding="utf-8")
        print(f"Wrote {args.output}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
