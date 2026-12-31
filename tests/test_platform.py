"""Platform v2 calculators: exact formulas, validation and edges."""
import unittest

import qatra
from qatra.irrigation import CROP_KC
from qatra.platform import (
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


class TestCropChoice(unittest.TestCase):
    def test_budgets(self):
        self.assertEqual(AVAILABILITY_BUDGET_MM_WEEK,
                         {"low": 18.0, "medium": 28.0, "high": 40.0})
        for availability, budget in AVAILABILITY_BUDGET_MM_WEEK.items():
            result = crop_choice("sahel", availability)
            self.assertEqual(result["budget_mm_week"], budget)
            self.assertEqual(result["region"], "sahel")
            self.assertEqual(result["availability"], availability)

    def test_need_formula_south_olive(self):
        # climate_factor(south) = 1.30 - 22/200 = 1.19
        # need = 35 * 0.65 * 1.19 / 0.90 = 30.08 mm/week
        result = crop_choice("south", "low", area_ha=2)
        olive = result["ranked"][0]
        self.assertEqual(olive["crop"], "olive")
        self.assertAlmostEqual(olive["need_mm_week"], 30.08, places=2)
        self.assertAlmostEqual(olive["m3_week"], 601.61, places=2)

    def test_suitability_formula_and_clamp(self):
        # olive, south, low: 100 - 3*(30.08-18) - 5*0.65 + (22-50)*0.1 = 57.7
        result = crop_choice("south", "low")
        by_crop = {r["crop"]: r for r in result["ranked"]}
        self.assertAlmostEqual(by_crop["olive"]["suitability"], 57.7, places=1)
        # potato is far over budget: raw score is negative, clamped to 0
        self.assertEqual(by_crop["potato"]["suitability"], 0.0)
        for row in result["ranked"]:
            self.assertTrue(0.0 <= row["suitability"] <= 100.0)

    def test_ranked_descending_and_recommended_is_top(self):
        result = crop_choice("centre_west", "medium")
        scores = [r["suitability"] for r in result["ranked"]]
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertEqual(result["recommended"], result["ranked"][0]["crop"])
        self.assertEqual({r["crop"] for r in result["ranked"]}, set(CROP_KC))

    def test_verdicts_fits_tight_over(self):
        # Northwest, medium (28): olive 23.0 fits, wheat ~30.1 tight,
        # tomato ~37.2 over (> 1.25*28 = 35).
        result = crop_choice("northwest", "medium")
        by_crop = {r["crop"]: r for r in result["ranked"]}
        self.assertEqual(by_crop["olive"]["verdict"], "fits")
        self.assertEqual(by_crop["wheat"]["verdict"], "tight")
        self.assertEqual(by_crop["tomato"]["verdict"], "over")

    def test_area_scales_m3_not_need(self):
        one = crop_choice("sahel", "high", area_ha=1)["ranked"][0]
        three = crop_choice("sahel", "high", area_ha=3)["ranked"][0]
        self.assertEqual(one["need_mm_week"], three["need_mm_week"])
        self.assertAlmostEqual(three["m3_week"], 3 * one["m3_week"], places=1)

    def test_validation(self):
        with self.assertRaises(ValueError):
            crop_choice("nowhere", "low")
        with self.assertRaises(ValueError):
            crop_choice("south", "plenty")
        with self.assertRaises(ValueError):
            crop_choice("south", "low", area_ha=0)
        with self.assertRaises(ValueError):
            crop_choice("south", "low", area_ha=-1)
        with self.assertRaises(ValueError):
            crop_choice("south", "low", area_ha="big")


class TestRainwaterHarvesting(unittest.TestCase):
    def test_roof_formula(self):
        # 100 m2 * 450 mm / 1000 * 0.85 = 38.25 m3/year
        result = rainwater_harvesting(100, 450)
        self.assertAlmostEqual(result["m3_year"], 38.25)
        self.assertAlmostEqual(result["litres_year"], 38250.0)
        self.assertAlmostEqual(result["days_of_supply"], 191.25)  # /200 L
        # tank = min(38.25, 200*30/1000) = 6.0
        self.assertAlmostEqual(result["tank_suggestion_m3"], 6.0)

    def test_surface_coefficients(self):
        self.assertEqual(RUNOFF_COEFFICIENTS,
                         {"roof": 0.85, "paved": 0.70, "land": 0.35})
        paved = rainwater_harvesting(100, 1000, surface="paved")
        land = rainwater_harvesting(100, 1000, surface="land")
        self.assertAlmostEqual(paved["m3_year"], 70.0)
        self.assertAlmostEqual(land["m3_year"], 35.0)

    def test_tank_minimum_and_zero(self):
        # 10*100/1000*0.35 = 0.35 m3 -> tank floored at 0.5 m3
        small = rainwater_harvesting(10, 100, surface="land")
        self.assertAlmostEqual(small["m3_year"], 0.35)
        self.assertAlmostEqual(small["tank_suggestion_m3"], 0.5)
        zero = rainwater_harvesting(0, 450)
        self.assertEqual(zero["m3_year"], 0.0)
        self.assertEqual(zero["tank_suggestion_m3"], 0.0)
        self.assertEqual(zero["days_of_supply"], 0.0)

    def test_tank_capped_by_rainfall(self):
        # Plenty of need, little rain: tank cannot exceed what falls.
        result = rainwater_harvesting(20, 200, daily_need_litres=1000)
        self.assertAlmostEqual(result["m3_year"], 3.4)  # 20*200/1000*0.85
        self.assertAlmostEqual(result["tank_suggestion_m3"], 3.4)

    def test_validation(self):
        with self.assertRaises(ValueError):
            rainwater_harvesting(-1, 450)
        with self.assertRaises(ValueError):
            rainwater_harvesting(100, -5)
        with self.assertRaises(ValueError):
            rainwater_harvesting(100, 450, surface="glass")
        with self.assertRaises(ValueError):
            rainwater_harvesting(100, 450, daily_need_litres=0)


class TestLeakCheck(unittest.TestCase):
    def test_meter_formula(self):
        # (100.04-100)*1000*24/8 = 120 L/day
        result = leak_check(100, 100.04, hours=8)
        self.assertAlmostEqual(result["meter_litres_day"], 120.0)
        self.assertAlmostEqual(result["total_litres_day"], 120.0)
        self.assertAlmostEqual(result["monthly_m3"], 3.6)
        self.assertAlmostEqual(result["yearly_m3"], 43.8)
        self.assertEqual(result["severity"], "major")
        self.assertEqual(result["method"], "meter")

    def test_drip_formula(self):
        # 30 drips/min * 0.36 = 10.8 L/day
        result = leak_check(drips_per_minute=30)
        self.assertAlmostEqual(result["drip_litres_day"], 10.8)
        self.assertAlmostEqual(result["total_litres_day"], 10.8)
        self.assertAlmostEqual(result["monthly_m3"], 0.32)
        self.assertEqual(result["severity"], "serious")
        self.assertEqual(result["method"], "drips")

    def test_meter_wins_over_drips(self):
        result = leak_check(50, 50.01, hours=24, drips_per_minute=100)
        self.assertAlmostEqual(result["total_litres_day"], 10.0)
        self.assertEqual(result["method"], "meter")

    def test_zero_meter_falls_back_to_drips(self):
        result = leak_check(50, 50, hours=8, drips_per_minute=10)
        self.assertAlmostEqual(result["total_litres_day"], 3.6)
        self.assertEqual(result["method"], "drips")

    def test_severity_boundaries(self):
        cases = [(0, "none"), (10, "small"), (100, "serious"), (200, "major")]
        for drips, severity in cases:  # L/day = drips * 0.36
            self.assertEqual(leak_check(drips_per_minute=drips)["severity"],
                             severity)
        self.assertEqual(leak_check()["severity"], "none")
        self.assertEqual(leak_check()["total_litres_day"], 0.0)

    def test_validation(self):
        with self.assertRaises(ValueError):
            leak_check(100, 99)  # end before start
        with self.assertRaises(ValueError):
            leak_check(100)  # only one reading
        with self.assertRaises(ValueError):
            leak_check(hours=0)
        with self.assertRaises(ValueError):
            leak_check(drips_per_minute=-1)


class TestBillEstimator(unittest.TestCase):
    def test_formula(self):
        result = bill_estimator(12, 0.5, saving_pct=20, people=4)
        self.assertAlmostEqual(result["saved_m3"], 2.4)
        self.assertAlmostEqual(result["new_monthly_m3"], 9.6)
        self.assertAlmostEqual(result["money_saved_tnd_month"], 1.2)
        self.assertAlmostEqual(result["money_saved_tnd_year"], 14.4)
        self.assertAlmostEqual(result["litres_per_person_day"], 100.0)

    def test_defaults_and_note(self):
        result = bill_estimator(10, 1)
        self.assertAlmostEqual(result["saved_m3"], 2.0)  # default 20%
        self.assertIn("user-entered", result["note"])
        self.assertIn("not an official", result["note"])

    def test_zero_edges(self):
        result = bill_estimator(0, 0, saving_pct=100, people=1)
        self.assertEqual(result["saved_m3"], 0.0)
        self.assertEqual(result["money_saved_tnd_year"], 0.0)
        self.assertEqual(result["litres_per_person_day"], 0.0)

    def test_validation(self):
        with self.assertRaises(ValueError):
            bill_estimator(-1, 0.5)
        with self.assertRaises(ValueError):
            bill_estimator(12, -0.5)
        with self.assertRaises(ValueError):
            bill_estimator(12, 0.5, saving_pct=101)
        with self.assertRaises(ValueError):
            bill_estimator(12, 0.5, people=0)
        with self.assertRaises(ValueError):
            bill_estimator(12, 0.5, people=2.5)


class TestMunicipalityPlan(unittest.TestCase):
    def test_formula(self):
        result = municipality_plan(50000, 2_000_000, 30, 50, 10)
        # leak_saved = 2e6*0.30*0.50; delivered = 2e6*0.70;
        # efficiency_saved = 1.4e6*0.10
        self.assertAlmostEqual(result["leak_saved_m3_year"], 300_000)
        self.assertAlmostEqual(result["delivered_m3_year"], 1_400_000)
        self.assertAlmostEqual(result["efficiency_saved_m3_year"], 140_000)
        self.assertAlmostEqual(result["total_saved_m3_year"], 440_000)
        self.assertAlmostEqual(result["pct_of_supply"], 22.0)

    def test_people_equivalent_assumption_labelled(self):
        result = municipality_plan(50000, 2_000_000, 30, 50, 10)
        # 440000*1000/(100*365) = 12054.79 people at 100 L/person/day
        self.assertAlmostEqual(result["people_equivalent"], 12054.79, places=2)
        self.assertIn("100", result["assumption"])

    def test_zero_supply_edge(self):
        result = municipality_plan(1000, 0, 30, 50, 10)
        self.assertEqual(result["total_saved_m3_year"], 0.0)
        self.assertEqual(result["pct_of_supply"], 0.0)
        self.assertEqual(result["people_equivalent"], 0.0)

    def test_validation(self):
        with self.assertRaises(ValueError):
            municipality_plan(0, 1000, 30, 50, 10)
        with self.assertRaises(ValueError):
            municipality_plan(1000, -1, 30, 50, 10)
        with self.assertRaises(ValueError):
            municipality_plan(1000, 1000, 101, 50, 10)
        with self.assertRaises(ValueError):
            municipality_plan(1000, 1000, 30, -1, 10)
        with self.assertRaises(ValueError):
            municipality_plan(1000, 1000, 30, 50, 101)


class TestRegionPriorityRanking(unittest.TestCase):
    def test_ranked_desc_with_ranks(self):
        ranking = region_priority_ranking()
        self.assertEqual(len(ranking), 6)
        self.assertEqual([r["rank"] for r in ranking], [1, 2, 3, 4, 5, 6])
        scores = [r["risk_score"] for r in ranking]
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertEqual(ranking[0]["region_id"], "south")
        self.assertEqual(ranking[-1]["region_id"], "northwest")
        self.assertTrue(all(r["indices_are_illustrative"] for r in ranking))

    def test_scenario_changes_scores(self):
        dry = region_priority_ranking({"rainfall_change_pct": -30})
        base = region_priority_ranking()
        self.assertGreater(dry[0]["risk_score"], base[0]["risk_score"])
        self.assertEqual(dry[0]["risk_band"], "severe")

    def test_validation(self):
        with self.assertRaises(ValueError):
            region_priority_ranking({"rainfall_change_pct": -99})
        with self.assertRaises(ValueError):
            region_priority_ranking({"unknown_field": 1})


class TestSchoolAudit(unittest.TestCase):
    def test_formula_with_leaking_taps(self):
        # leak = 3*30 = 90 L/day; now = (500*25+90)*190/1000 = 2392.1 m3
        # target = 500*15*190/1000 = 1425 m3
        result = school_audit(500, leaking_taps=3)
        self.assertAlmostEqual(result["leak_litres_day"], 90.0)
        self.assertAlmostEqual(result["m3_year_now"], 2392.1)
        self.assertAlmostEqual(result["m3_year_target"], 1425.0)
        self.assertAlmostEqual(result["m3_year_saved"], 967.1)
        self.assertAlmostEqual(result["saving_pct"], 40.43, places=2)
        self.assertAlmostEqual(result["litres_per_student_day_effective"], 25.18)

    def test_defaults(self):
        # 100 students, 190 days, 25 -> 15 L/student/day, no leaks
        result = school_audit(100)
        self.assertAlmostEqual(result["m3_year_now"], 475.0)
        self.assertAlmostEqual(result["m3_year_target"], 285.0)
        self.assertAlmostEqual(result["m3_year_saved"], 190.0)
        self.assertAlmostEqual(result["saving_pct"], 40.0)
        self.assertAlmostEqual(result["litres_per_student_day_effective"], 25.0)
        self.assertEqual(result["leak_litres_day"], 0.0)

    def test_custom_days_and_target_above_now(self):
        result = school_audit(200, school_days_year=100,
                              litres_per_student_day=10,
                              target_litres_per_student_day=20)
        self.assertAlmostEqual(result["m3_year_now"], 200.0)
        self.assertAlmostEqual(result["m3_year_target"], 400.0)
        # Saving is clamped at 0 and flagged, never shown negative.
        self.assertEqual(result["m3_year_saved"], 0.0)
        self.assertEqual(result["saving_pct"], 0.0)
        self.assertTrue(result["target_above_now"])

    def test_validation(self):
        with self.assertRaises(ValueError):
            school_audit(0)
        with self.assertRaises(ValueError):
            school_audit(100.5)
        with self.assertRaises(ValueError):
            school_audit(100, school_days_year=0)
        with self.assertRaises(ValueError):
            school_audit(100, school_days_year=366)
        with self.assertRaises(ValueError):
            school_audit(100, litres_per_student_day=-1)
        with self.assertRaises(ValueError):
            school_audit(100, target_litres_per_student_day=-1)
        with self.assertRaises(ValueError):
            school_audit(100, leaking_taps=-1)


class TestHotelPlan(unittest.TestCase):
    def test_formula(self):
        # guest_nights = 100*365*0.60*2 = 43800
        result = hotel_plan(100, 60, 2, 300, 200)
        self.assertAlmostEqual(result["guest_nights_year"], 43800)
        self.assertAlmostEqual(result["m3_year_now"], 13140)
        self.assertAlmostEqual(result["m3_year_target"], 8760)
        self.assertAlmostEqual(result["m3_year_saved"], 4380)
        self.assertAlmostEqual(result["saving_pct"], 33.33, places=2)
        self.assertAlmostEqual(result["litres_per_occupied_room_night"], 600)

    def test_zero_occupancy_edge(self):
        result = hotel_plan(50, 0, 1.5, 250, 180)
        self.assertEqual(result["guest_nights_year"], 0.0)
        self.assertEqual(result["m3_year_now"], 0.0)
        self.assertEqual(result["saving_pct"], 0.0)
        self.assertAlmostEqual(result["litres_per_occupied_room_night"], 375)

    def test_target_above_now_clamps_saving_at_zero(self):
        result = hotel_plan(10, 100, 1, 200, 300)
        self.assertEqual(result["m3_year_saved"], 0.0)
        self.assertEqual(result["saving_pct"], 0.0)
        self.assertTrue(result["target_above_now"])

    def test_validation(self):
        with self.assertRaises(ValueError):
            hotel_plan(0, 60, 2, 300, 200)
        with self.assertRaises(ValueError):
            hotel_plan(100, 101, 2, 300, 200)
        with self.assertRaises(ValueError):
            hotel_plan(100, 60, 0, 300, 200)
        with self.assertRaises(ValueError):
            hotel_plan(100, 60, 2, -1, 200)
        with self.assertRaises(ValueError):
            hotel_plan(100, 60, 2, 300, -1)


class TestNextLevel(unittest.TestCase):
    def test_weather_advice_replaces_irrigation(self):
        # 12 mm forecast, 80% effective = 9.6 mm, capped by need 30
        r = weather_irrigation_advice(12, 30, area_ha=2)
        self.assertAlmostEqual(r["effective_rain_mm"], 9.6)
        self.assertAlmostEqual(r["m3_saved_per_ha"], 96.0)
        self.assertAlmostEqual(r["m3_saved"], 192.0)
        self.assertEqual(r["action"], "reduce")

    def test_weather_advice_caps_at_need_and_ignores_drizzle(self):
        r = weather_irrigation_advice(100, 20)
        self.assertAlmostEqual(r["effective_rain_mm"], 20.0)
        r = weather_irrigation_advice(3, 30)
        self.assertEqual(r["effective_rain_mm"], 0.0)
        self.assertEqual(r["action"], "water_as_planned")

    def test_today_decision_actions(self):
        self.assertEqual(today_decision(12, 30)["action"], "delay")
        self.assertEqual(today_decision(12, 30)["delay_days"], 2)
        self.assertEqual(today_decision(7, 30)["action"], "reduce")
        self.assertEqual(today_decision(1, 30)["action"], "water_as_planned")

    def test_today_decision_no_forecast_never_invents_rain(self):
        r = today_decision(None, 30)
        self.assertEqual(r["action"], "no_forecast")
        self.assertIsNone(r["forecast_rain_mm_7d"])
        self.assertEqual(r["m3_saved"], 0.0)
        self.assertEqual(r["dam_filling_pct"], 42.3)

    def test_crop_economics(self):
        # need 25 mm/week * 20 weeks * 10 = 5000 m3/ha; 8 t * 900 = 7200
        r = crop_economics(25, 8, 900)
        self.assertAlmostEqual(r["season_m3_per_ha"], 5000.0)
        self.assertAlmostEqual(r["dinar_per_m3"], 1.44)
        with self.assertRaises(ValueError):
            crop_economics(25, 0, 900)

    def test_household_plan_ranks_leak_first(self):
        plan = household_plan(leak_litres_day=100, showers_per_day=4,
                              laundry_loads_week=5, garden_m2=40,
                              monthly_m3=15)
        self.assertEqual(plan[0]["action"], "fix_leak")
        self.assertAlmostEqual(plan[0]["estimated_saving"], 3.0)
        # Leak pinned first; the rest ranked by estimated saving.
        savings = [a["estimated_saving"] for a in plan[1:]]
        self.assertEqual(savings, sorted(savings, reverse=True))

    def test_school_and_hotel_plans_ranked(self):
        plan = school_plan(600, leaking_taps=3)
        self.assertEqual(plan[0]["action"], "repair_taps")
        self.assertAlmostEqual(plan[0]["estimated_saving"], 17.1)
        plan = hotel_plan_ranked(80, 65, 1.8, 300, 220)
        self.assertEqual(plan[0]["action"], "shower_heads")
        self.assertGreater(plan[0]["estimated_saving"],
                           plan[1]["estimated_saving"])

    def test_least_thirsty_label_when_over_budget(self):
        # South, low budget: even olive needs ~30 mm > 18 budget
        r = crop_choice("south", "low")
        self.assertEqual(r["ranked"][0]["verdict"], "over")
        self.assertEqual(r["recommended_label"], "least_thirsty")
        r = crop_choice("northwest", "high")
        self.assertEqual(r["recommended_label"], "recommended")


class TestPackageExports(unittest.TestCase):
    def test_version_and_exports(self):
        self.assertEqual(qatra.__version__, "2.1.0")
        for name in ("crop_choice", "rainwater_harvesting", "leak_check",
                     "bill_estimator", "municipality_plan",
                     "region_priority_ranking", "school_audit",
                     "hotel_plan", "today_decision",
                     "weather_irrigation_advice", "crop_economics",
                     "household_plan", "school_plan", "hotel_plan_ranked",
                     "AVAILABILITY_BUDGET_MM_WEEK", "RUNOFF_COEFFICIENTS"):
            self.assertTrue(hasattr(qatra, name), name)
            self.assertIn(name, qatra.__all__)


if __name__ == "__main__":
    unittest.main()
