"""Synthetic scenario engine for the QATRA Tunisia Water Twin.

EDUCATIONAL MODEL: outputs are illustrative scenario scores derived from
public aggregate data plus clearly-labelled illustrative regional indices.
They are not official statistics or forecasts.

Transparent risk formula (per region, every component clamped to 0-100):

    risk = 0.30 * scarcity          (100 - supply_index, scenario-adjusted)
         + 0.20 * demand_pressure   (demand_index, scenario-adjusted)
         + 0.20 * groundwater       (groundwater_stress, scenario-adjusted)
         + 0.15 * reserve_deficit   (100 - reserve_index, scenario-adjusted)
         + 0.10 * population        (population_pressure, scenario-adjusted)
         + 0.05 * agriculture       (agriculture_share, scenario-adjusted)

Weights sum to 1.0, so risk is always in [0, 100].
Scenario adjustments are linear and monotonic by construction:
less rain / more demand growth / higher agriculture share raise risk;
efficiency gains lower it. See ``_adjusted_components`` for exact terms.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .data import list_regions

WEIGHTS = {
    "scarcity": 0.30,
    "demand_pressure": 0.20,
    "groundwater": 0.20,
    "reserve_deficit": 0.15,
    "population": 0.10,
    "agriculture": 0.05,
}

# Valid input ranges: (min, max, default). Out-of-range raises ValueError.
RANGES = {
    "rainfall_change_pct": (-50.0, 30.0, 0.0),
    "demand_growth_pct": (0.0, 60.0, 0.0),
    "agriculture_share_pct": (30.0, 95.0, 75.0),
    "efficiency_gain_pct": (0.0, 60.0, 0.0),
}

BASELINE_AGRICULTURE_SHARE_PCT = 75.0  # ~2.88 of 3.85 km3 (FAO AQUASTAT)
BASELINE_RESERVE_MONTHS = 9.0  # synthetic anchor, not an official figure

MODEL_LABEL = "Synthetic scenario model — illustrative, educational estimates only"


def clamp(value, low=0.0, high=100.0):
    return max(low, min(high, float(value)))


def _validate(name, value):
    low, high, _ = RANGES[name]
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a number, got {value!r}")
    if not (low <= float(value) <= high):
        raise ValueError(f"{name}={value} is outside the valid range [{low}, {high}]")
    return float(value)


@dataclass(frozen=True)
class ScenarioInput:
    rainfall_change_pct: float = 0.0
    demand_growth_pct: float = 0.0
    agriculture_share_pct: float = BASELINE_AGRICULTURE_SHARE_PCT
    efficiency_gain_pct: float = 0.0

    def __post_init__(self):
        for name in RANGES:
            object.__setattr__(self, name, _validate(name, getattr(self, name)))

    @classmethod
    def from_dict(cls, data):
        if data is None:
            return cls()
        if isinstance(data, cls):
            return data
        if not isinstance(data, dict):
            raise ValueError(f"scenario must be a dict or ScenarioInput, got {data!r}")
        unknown = set(data) - set(RANGES)
        if unknown:
            raise ValueError(
                f"Unknown scenario field(s): {', '.join(sorted(unknown))}. "
                f"Valid fields: {', '.join(RANGES)}"
            )
        return cls(**data)

    def to_dict(self):
        return {name: getattr(self, name) for name in RANGES}


def risk_band(score):
    """low < 35 <= moderate < 55 <= high < 75 <= severe."""
    if isinstance(score, bool) or not isinstance(score, (int, float)):
        raise ValueError(f"score must be a number, got {score!r}")
    if not (0.0 <= float(score) <= 100.0):
        raise ValueError(f"score={score} is outside [0, 100]")
    if score < 35:
        return "low"
    if score < 55:
        return "moderate"
    if score < 75:
        return "high"
    return "severe"


def _adjusted_components(region, s: ScenarioInput):
    rain, demand, eff = s.rainfall_change_pct, s.demand_growth_pct, s.efficiency_gain_pct
    ag_delta = s.agriculture_share_pct - BASELINE_AGRICULTURE_SHARE_PCT
    return {
        "scarcity": clamp((100 - region["supply_index"]) - 0.7 * rain
                          + 0.2 * demand - 0.3 * eff),
        "demand_pressure": clamp(region["demand_index"] * (1 + demand / 100.0)
                                 * (1 - 0.6 * eff / 100.0) - 0.1 * rain),
        "groundwater": clamp(region["groundwater_stress"] - 0.4 * rain
                             + 0.25 * demand - 0.4 * eff + 0.3 * ag_delta),
        "reserve_deficit": clamp((100 - region["reserve_index"]) - 0.8 * rain
                                 + 0.3 * demand - 0.2 * eff),
        "population": clamp(region["population_pressure"] + 0.2 * demand),
        "agriculture": clamp(region["agriculture_share"]
                             * (s.agriculture_share_pct / BASELINE_AGRICULTURE_SHARE_PCT)
                             * (1 - 0.5 * eff / 100.0) - 0.2 * rain),
    }


def region_risk(region, scenario=None):
    """Risk dict for one region dict under a scenario."""
    s = ScenarioInput.from_dict(scenario)
    components = _adjusted_components(region, s)
    score = round(sum(WEIGHTS[k] * v for k, v in components.items()), 2)
    return {
        "region_id": region["id"],
        "name_en": region["name_en"],
        "name_fr": region["name_fr"],
        "name_ar": region["name_ar"],
        "risk_score": score,
        "risk_band": risk_band(score),
        "components": {k: round(v, 2) for k, v in components.items()},
        "indices_are_illustrative": True,
    }


def reserve_projection_months(scenario=None):
    """Synthetic reserve horizon in months (illustrative, not a forecast).

    months = 9 * (1 + rainfall/100) / (1 + demand_growth/100)
             * (1 + efficiency/200) * (75 / agriculture_share), clamped [1, 24]
    """
    s = ScenarioInput.from_dict(scenario)
    months = (BASELINE_RESERVE_MONTHS * (1 + s.rainfall_change_pct / 100.0)
              / (1 + s.demand_growth_pct / 100.0)
              * (1 + s.efficiency_gain_pct / 200.0)
              * (BASELINE_AGRICULTURE_SHARE_PCT / s.agriculture_share_pct))
    return round(clamp(months, 1.0, 24.0), 2)


@dataclass
class ScenarioResult:
    scenario: dict
    regions: list
    national: dict
    reserve_projection_months: float
    alerts: list = field(default_factory=list)
    model_label: str = MODEL_LABEL
    weights: dict = field(default_factory=lambda: dict(WEIGHTS))

    def to_dict(self):
        return {
            "model_label": self.model_label,
            "scenario": self.scenario,
            "weights": self.weights,
            "regions": self.regions,
            "national": self.national,
            "reserve_projection_months": self.reserve_projection_months,
            "alerts": self.alerts,
        }


def run_scenario(scenario=None, regions=None):
    """Run a scenario over all regions; returns a ScenarioResult.

    ``scenario`` may be None (baseline), a dict, or a ScenarioInput.
    """
    s = ScenarioInput.from_dict(scenario)
    region_list = regions if regions is not None else list_regions()
    if not region_list:
        raise ValueError("regions must not be empty")
    results = [region_risk(r, s) for r in region_list]

    scores = [r["risk_score"] for r in results]
    pop_weights = [r["population_pressure"] for r in region_list]
    weighted = sum(sc * w for sc, w in zip(scores, pop_weights)) / sum(pop_weights)
    worst = max(results, key=lambda r: r["risk_score"])
    best = min(results, key=lambda r: r["risk_score"])
    band_counts = {b: sum(1 for r in results if r["risk_band"] == b)
                   for b in ("low", "moderate", "high", "severe")}
    national_score = round(weighted, 2)
    months = reserve_projection_months(s)

    alerts = []
    for r in results:
        if r["risk_band"] == "severe":
            alerts.append(f"Severe illustrative risk in {r['name_en']} "
                          f"({r['risk_score']:.1f}/100).")
        elif r["risk_band"] == "high":
            alerts.append(f"High illustrative risk in {r['name_en']} "
                          f"({r['risk_score']:.1f}/100).")
        if r["components"]["groundwater"] >= 85:
            alerts.append(f"Groundwater stress is very high in {r['name_en']} "
                          "in this scenario — prioritise efficiency and recharge-friendly use.")
    if s.rainfall_change_pct <= -20:
        alerts.append("Rainfall is at least 20% below baseline in this scenario; "
                      "expect tighter reserves.")
    if months < 6:
        alerts.append(f"Synthetic reserve projection falls to {months:.1f} months "
                      "(illustrative, not a forecast).")
    if s.efficiency_gain_pct >= 20:
        alerts.append("Efficiency gains of 20%+ materially offset demand pressure "
                      "in this scenario.")

    national = {
        "risk_score": national_score,
        "risk_band": risk_band(national_score),
        "mean_region_risk": round(sum(scores) / len(scores), 2),
        "highest_risk_region": worst["region_id"],
        "lowest_risk_region": best["region_id"],
        "band_counts": band_counts,
    }
    return ScenarioResult(scenario=s.to_dict(), regions=results, national=national,
                          reserve_projection_months=months, alerts=alerts)
