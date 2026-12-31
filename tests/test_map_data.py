"""Governorate map data: 24 real ADM1 units, grouped into six regions.

Geometry source: geoBoundaries gbOpen TUN ADM1 (OpenStreetMap
contributors), ODbL 1.0 — see docs/DATA_SOURCES.md.
"""
import json
import re
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_governorates_js():
    text = (ROOT / "js" / "governorates.js").read_text(encoding="utf-8")
    match = re.search(r"window\.QATRA_GOVERNORATES = (\[.*\]);", text, re.S)
    assert match, "governorates payload not found"
    return json.loads(match.group(1))


class GovernorateMapTests(unittest.TestCase):
    def test_24_governorates_with_trilingual_names(self):
        govs = load_governorates_js()
        self.assertEqual(len(govs), 24)
        self.assertEqual(len({g["iso"] for g in govs}), 24)
        for gov in govs:
            for key in ("en", "fr", "ar", "region", "d"):
                self.assertTrue(gov[key], f"{gov['iso']} missing {key}")
            self.assertTrue(gov["d"].startswith("M"))
            self.assertTrue(gov["d"].endswith("Z"))

    def test_region_grouping_counts(self):
        counts = Counter(g["region"] for g in load_governorates_js())
        self.assertEqual(
            counts,
            {
                "northwest": 4,
                "greater_tunis": 4,
                "cap_bon_northeast": 3,
                "centre_west": 3,
                "sahel": 4,
                "south": 6,
            },
        )

    def test_geojson_matches_js_and_carries_odbl_attribution(self):
        geo = json.loads(
            (ROOT / "data" / "tunisia_governorates.geojson").read_text(encoding="utf-8")
        )
        self.assertEqual(geo["license"], "ODbL-1.0")
        self.assertIn("OpenStreetMap", geo["attribution"])
        self.assertEqual(len(geo["features"]), 24)
        js_isos = {g["iso"] for g in load_governorates_js()}
        geo_isos = {f["properties"]["shapeISO"] for f in geo["features"]}
        self.assertEqual(js_isos, geo_isos)

    def test_map_geometry_stays_light(self):
        size = (ROOT / "js" / "governorates.js").stat().st_size
        self.assertLess(size, 80_000)


if __name__ == "__main__":
    unittest.main()
