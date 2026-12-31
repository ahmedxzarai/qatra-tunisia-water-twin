import unittest

from qatra import household_saver, restriction_risk


class TestHousehold(unittest.TestCase):
    def test_basic_estimate_and_saving(self):
        out = household_saver(people=4, showers_per_day=4,
                              laundry_loads_per_week=5, garden_area_m2=30,
                              has_leak=True)
        self.assertGreater(out["litres_per_day_now"], out["litres_per_day_optimised"])
        self.assertGreater(out["saving_pct"], 0)
        self.assertLess(out["saving_pct"], 100)
        self.assertAlmostEqual(
            out["litres_saved_per_day"],
            out["litres_per_day_now"] - out["litres_per_day_optimised"], places=1)

    def test_more_people_more_water(self):
        self.assertGreater(household_saver(6)["litres_per_day_now"],
                           household_saver(2)["litres_per_day_now"])

    def test_leak_adds_and_is_removed_when_optimised(self):
        leaky = household_saver(3, has_leak=True)
        fixed = household_saver(3, has_leak=False)
        self.assertAlmostEqual(leaky["litres_per_day_now"]
                               - fixed["litres_per_day_now"], 30.0)
        self.assertEqual(leaky["litres_per_day_optimised"],
                         fixed["litres_per_day_optimised"])
        self.assertTrue(any("leak" in t.lower() for t in leaky["tips"]))

    def test_garden_bool_and_area(self):
        self.assertGreater(household_saver(2, garden_area_m2=True)["litres_per_day_now"],
                           household_saver(2, garden_area_m2=False)["litres_per_day_now"])
        self.assertGreater(household_saver(2, garden_area_m2=100)["litres_per_day_now"],
                           household_saver(2, garden_area_m2=10)["litres_per_day_now"])

    def test_showers_and_laundry_add_water(self):
        base = household_saver(2, showers_per_day=0, laundry_loads_per_week=0)
        busy = household_saver(2, showers_per_day=4, laundry_loads_per_week=7)
        self.assertGreater(busy["litres_per_day_now"], base["litres_per_day_now"])

    def test_restriction_risk_from_scenario(self):
        dry = household_saver(4, scenario={"rainfall_change_pct": -50,
                                           "demand_growth_pct": 60})
        wet = household_saver(4, scenario={"rainfall_change_pct": 30,
                                           "efficiency_gain_pct": 60})
        order = ["low", "moderate", "high", "severe"]
        self.assertGreater(order.index(dry["restriction_risk"]),
                           order.index(wet["restriction_risk"]))

    def test_restriction_risk_direct_score(self):
        self.assertEqual(restriction_risk(risk_score=10), "low")
        self.assertEqual(restriction_risk(risk_score=90), "severe")
        self.assertEqual(restriction_risk(60), "high")

    def test_tips_and_assumptions_present(self):
        out = household_saver(4, garden_area_m2=20)
        self.assertTrue(out["tips"])
        self.assertIn("shower_litres", out["assumptions"])

    def test_validation_errors(self):
        for kwargs in ({"people": 0}, {"people": 2.5}, {"people": "four"},
                       {"people": 4, "showers_per_day": -1},
                       {"people": 4, "laundry_loads_per_week": -1},
                       {"people": 4, "garden_area_m2": -5},
                       {"people": 4, "has_leak": "yes"}):
            with self.assertRaises(ValueError, msg=str(kwargs)):
                household_saver(**kwargs)


if __name__ == "__main__":
    unittest.main()
