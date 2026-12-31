import unittest

from qatra import (WEIGHTS, ScenarioInput, clamp, reserve_projection_months,
                   risk_band, run_scenario)


class TestModel(unittest.TestCase):
    def test_weights_sum_to_one(self):
        self.assertAlmostEqual(sum(WEIGHTS.values()), 1.0)

    def test_baseline_structure(self):
        result = run_scenario().to_dict()
        self.assertEqual(len(result["regions"]), 6)
        self.assertIn("Synthetic", result["model_label"])
        self.assertEqual(result["scenario"]["rainfall_change_pct"], 0.0)
        self.assertEqual(result["scenario"]["agriculture_share_pct"], 75.0)
        self.assertEqual(sum(result["national"]["band_counts"].values()), 6)

    def test_scores_in_range(self):
        for scenario in (None, {"rainfall_change_pct": -50, "demand_growth_pct": 60},
                         {"rainfall_change_pct": 30, "efficiency_gain_pct": 60}):
            result = run_scenario(scenario)
            for r in result.regions:
                self.assertGreaterEqual(r["risk_score"], 0)
                self.assertLessEqual(r["risk_score"], 100)
                for v in r["components"].values():
                    self.assertGreaterEqual(v, 0)
                    self.assertLessEqual(v, 100)
            self.assertGreaterEqual(result.national["risk_score"], 0)
            self.assertLessEqual(result.national["risk_score"], 100)

    def test_less_rain_higher_risk_every_region(self):
        dry = {r["region_id"]: r["risk_score"]
               for r in run_scenario({"rainfall_change_pct": -30}).regions}
        wet = {r["region_id"]: r["risk_score"]
               for r in run_scenario({"rainfall_change_pct": 20}).regions}
        for rid in dry:
            self.assertGreater(dry[rid], wet[rid], rid)

    def test_efficiency_lowers_risk(self):
        base = run_scenario().national["risk_score"]
        eff = run_scenario({"efficiency_gain_pct": 40}).national["risk_score"]
        self.assertLess(eff, base)

    def test_demand_growth_raises_risk(self):
        self.assertGreater(
            run_scenario({"demand_growth_pct": 30}).national["risk_score"],
            run_scenario().national["risk_score"])

    def test_higher_agriculture_share_raises_risk(self):
        self.assertGreater(
            run_scenario({"agriculture_share_pct": 90}).national["risk_score"],
            run_scenario({"agriculture_share_pct": 50}).national["risk_score"])

    def test_south_riskier_than_northwest_at_baseline(self):
        scores = {r["region_id"]: r["risk_score"] for r in run_scenario().regions}
        self.assertGreater(scores["south"], scores["northwest"])
        self.assertEqual(run_scenario().national["lowest_risk_region"], "northwest")

    def test_risk_bands(self):
        self.assertEqual(risk_band(0), "low")
        self.assertEqual(risk_band(34.99), "low")
        self.assertEqual(risk_band(35), "moderate")
        self.assertEqual(risk_band(55), "high")
        self.assertEqual(risk_band(75), "severe")
        self.assertEqual(risk_band(100), "severe")

    def test_risk_band_rejects_out_of_range(self):
        for bad in (-1, 101, "high"):
            with self.assertRaises(ValueError):
                risk_band(bad)

    def test_validation_errors_are_clear(self):
        cases = [
            ({"rainfall_change_pct": -51}, "rainfall_change_pct"),
            ({"rainfall_change_pct": 31}, "rainfall_change_pct"),
            ({"demand_growth_pct": -1}, "demand_growth_pct"),
            ({"agriculture_share_pct": 10}, "agriculture_share_pct"),
            ({"efficiency_gain_pct": 61}, "efficiency_gain_pct"),
            ({"rainfall_change_pct": "dry"}, "rainfall_change_pct"),
        ]
        for scenario, field_name in cases:
            with self.assertRaisesRegex(ValueError, field_name):
                run_scenario(scenario)

    def test_unknown_scenario_field_rejected(self):
        with self.assertRaisesRegex(ValueError, "Unknown scenario field"):
            run_scenario({"magic_rain": 10})

    def test_scenario_input_object_accepted(self):
        result = run_scenario(ScenarioInput(rainfall_change_pct=-10))
        self.assertEqual(result.scenario["rainfall_change_pct"], -10.0)

    def test_reserve_projection_baseline_and_direction(self):
        self.assertEqual(reserve_projection_months(), 9.0)
        self.assertLess(reserve_projection_months({"rainfall_change_pct": -40}), 9.0)
        self.assertGreater(reserve_projection_months({"rainfall_change_pct": 30}), 9.0)
        self.assertLess(reserve_projection_months({"demand_growth_pct": 50}), 9.0)
        self.assertGreater(reserve_projection_months({"efficiency_gain_pct": 40}), 9.0)

    def test_reserve_projection_clamped(self):
        months = reserve_projection_months(
            {"rainfall_change_pct": -50, "demand_growth_pct": 60,
             "agriculture_share_pct": 95})
        self.assertGreaterEqual(months, 1.0)
        self.assertLessEqual(months, 24.0)

    def test_alerts_for_dry_scenario(self):
        result = run_scenario({"rainfall_change_pct": -40, "demand_growth_pct": 40})
        self.assertTrue(result.alerts)
        self.assertTrue(any("Rainfall" in a for a in result.alerts))

    def test_clamp(self):
        self.assertEqual(clamp(-5), 0.0)
        self.assertEqual(clamp(150), 100.0)
        self.assertEqual(clamp(42), 42.0)


if __name__ == "__main__":
    unittest.main()
