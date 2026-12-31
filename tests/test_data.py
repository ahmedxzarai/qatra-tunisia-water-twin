import json
import unittest
from pathlib import Path

from qatra import REGION_IDS, get_region, list_regions, load_data, national_stats, sources

ROOT = Path(__file__).resolve().parent.parent


class TestData(unittest.TestCase):
    def test_six_regions_in_order(self):
        self.assertEqual([r["id"] for r in list_regions()], list(REGION_IDS))
        self.assertEqual(len(list_regions()), 6)

    def test_region_fields_and_names(self):
        for r in list_regions():
            for key in ("name_en", "name_fr", "name_ar", "rainfall_mm",
                        "supply_index", "demand_index", "groundwater_stress",
                        "agriculture_share", "population_pressure", "reserve_index"):
                self.assertIn(key, r)
            self.assertTrue(r["name_ar"])

    def test_indices_in_range_and_labelled_illustrative(self):
        for r in list_regions():
            for key in ("supply_index", "demand_index", "groundwater_stress",
                        "agriculture_share", "population_pressure", "reserve_index"):
                self.assertGreaterEqual(r[key], 0)
                self.assertLessEqual(r[key], 100)
            self.assertTrue(r["indices_are_illustrative"])

    def test_rainfall_gradient_north_to_south(self):
        self.assertGreater(get_region("northwest")["rainfall_mm"],
                           get_region("south")["rainfall_mm"])
        self.assertGreater(get_region("northwest")["supply_index"],
                           get_region("south")["supply_index"])

    def test_national_cited_figures(self):
        n = national_stats()
        self.assertEqual(n["renewable_water_m3_per_person_per_year"], 378)
        self.assertEqual(n["total_renewable_water_km3"], 4.62)
        self.assertEqual(n["total_withdrawal_km3"], 3.85)
        self.assertEqual(n["agriculture_withdrawal_km3"], 2.88)
        self.assertEqual(n["municipal_withdrawal_km3"], 0.88)
        self.assertEqual(n["industry_withdrawal_km3"], 0.08)
        self.assertEqual(n["average_rainfall_mm"], 207)
        self.assertEqual(n["water_stress_pct"], 97.05)
        self.assertEqual(n["dam_filling_pct_2026_12_23"], 42.3)
        self.assertEqual(n["centre_dams_filling_pct_2026_12_23"], 9.3)
        self.assertEqual(n["cap_bon_dams_filling_pct_2026_12_23"], 57)

    def test_below_absolute_scarcity_threshold(self):
        n = national_stats()
        self.assertLess(n["renewable_water_m3_per_person_per_year"],
                        n["absolute_scarcity_threshold_m3_per_person_per_year"])

    def test_sources_have_urls(self):
        urls = [s["url"] for s in sources()]
        self.assertTrue(any("fao.org" in u for u in urls))
        self.assertTrue(any("worldbank.org" in u for u in urls))
        self.assertTrue(all(u.startswith("https://") for u in urls))

    def test_json_file_matches_package_and_labels_indices(self):
        raw = json.loads((ROOT / "data" / "tunisia_water.json").read_text(encoding="utf-8"))
        self.assertIn("ILLUSTRATIVE", raw["metadata"]["region_indices_note"])
        self.assertIn("NOT official", raw["metadata"]["region_indices_note"])
        self.assertEqual(len(raw["regions"]), 6)
        self.assertEqual(raw["national"], national_stats())

    def test_unknown_region_raises_clear_error(self):
        with self.assertRaisesRegex(ValueError, "Unknown region"):
            get_region("atlantis")

    def test_returned_data_is_a_copy(self):
        data = load_data()
        data["regions"][0]["supply_index"] = -999
        self.assertNotEqual(list_regions()[0]["supply_index"], -999)


if __name__ == "__main__":
    unittest.main()
