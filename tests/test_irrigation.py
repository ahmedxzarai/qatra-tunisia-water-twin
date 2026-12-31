import unittest

from qatra import CROP_KC, irrigation_advice

CROPS = ["olive", "tomato", "wheat", "citrus", "date_palm", "potato"]


class TestIrrigation(unittest.TestCase):
    def test_all_crops_supported(self):
        self.assertEqual(sorted(CROP_KC), sorted(CROPS))
        for crop in CROPS:
            out = irrigation_advice(crop, "loam", "cap_bon_northeast", 2, "drip")
            self.assertGreater(out["mm_per_week"], 0)
            self.assertGreater(out["m3_per_week"], 0)

    def test_m3_conversion(self):
        # 1 mm over 1 ha = 10 m3, so m3 = mm * ha * 10
        out = irrigation_advice("tomato", "loam", "sahel", 3, "drip")
        self.assertAlmostEqual(out["m3_per_week"], out["mm_per_week"] * 3 * 10, places=1)

    def test_area_scales_volume_not_depth(self):
        small = irrigation_advice("wheat", "loam", "northwest", 1, "sprinkler")
        big = irrigation_advice("wheat", "loam", "northwest", 10, "sprinkler")
        self.assertEqual(small["mm_per_week"], big["mm_per_week"])
        self.assertAlmostEqual(big["m3_per_week"], small["m3_per_week"] * 10, places=1)

    def test_drip_saves_vs_flood(self):
        drip = irrigation_advice("citrus", "loam", "cap_bon_northeast", 1, "drip")
        flood = irrigation_advice("citrus", "loam", "cap_bon_northeast", 1, "flood")
        self.assertLess(drip["mm_per_week"], flood["mm_per_week"])
        self.assertGreater(drip["saving_vs_flood_pct"], 30)
        self.assertEqual(flood["saving_vs_flood_pct"], 0.0)

    def test_method_ordering(self):
        mm = {m: irrigation_advice("potato", "loam", "centre_west", 1, m)["mm_per_week"]
              for m in ("drip", "sprinkler", "flood")}
        self.assertLess(mm["drip"], mm["sprinkler"])
        self.assertLess(mm["sprinkler"], mm["flood"])

    def test_sandy_needs_more_and_more_often_than_clay(self):
        sandy = irrigation_advice("tomato", "sandy", "sahel", 1, "drip")
        clay = irrigation_advice("tomato", "clay", "sahel", 1, "drip")
        self.assertGreater(sandy["mm_per_week"], clay["mm_per_week"])
        self.assertGreater(sandy["schedule_days_per_week"],
                           clay["schedule_days_per_week"])

    def test_thirsty_crop_needs_more_than_olive(self):
        self.assertGreater(
            irrigation_advice("potato", "loam", "sahel", 1)["mm_per_week"],
            irrigation_advice("olive", "loam", "sahel", 1)["mm_per_week"])

    def test_south_needs_more_than_northwest(self):
        self.assertGreater(
            irrigation_advice("olive", "loam", "south", 1)["mm_per_week"],
            irrigation_advice("olive", "loam", "northwest", 1)["mm_per_week"])

    def test_schedule_days_consistent(self):
        out = irrigation_advice("wheat", "sandy", "centre_west", 5, "drip")
        self.assertEqual(len(out["schedule_days"]), out["schedule_days_per_week"])
        self.assertAlmostEqual(out["mm_per_session"] * out["schedule_days_per_week"],
                               out["mm_per_week"], places=1)

    def test_drought_advice_present_and_contextual(self):
        out = irrigation_advice("date_palm", "sandy", "south", 4, "flood")
        joined = " ".join(out["drought_advice"]).lower()
        self.assertIn("groundwater", joined)
        self.assertIn("educational estimate", joined)

    def test_validation_errors(self):
        bad_calls = [
            ("banana", "loam", "south", 1, "drip"),
            ("olive", "rocky", "south", 1, "drip"),
            ("olive", "loam", "nowhere", 1, "drip"),
            ("olive", "loam", "south", 0, "drip"),
            ("olive", "loam", "south", -2, "drip"),
            ("olive", "loam", "south", 1, "hose"),
            ("olive", "loam", "south", "big", "drip"),
        ]
        for args in bad_calls:
            with self.assertRaises(ValueError, msg=str(args)):
                irrigation_advice(*args)


if __name__ == "__main__":
    unittest.main()
