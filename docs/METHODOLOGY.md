# QATRA — Methodology

QATRA (Tunisia Water Twin) is a small, transparent scenario model. This page
states what it computes, what it assumes, and where it must not be trusted —
so a reader can disagree with it productively.

## Purpose

To make one question explorable: **what happens to Tunisia's water when the
rain changes?** The model is a transparent weighted risk index over six
illustrative regions — not a hydrological simulation, not a stock-and-flow
loop, and not a forecast. It presents comparable scenario indices so a
reader can argue with the weights, not with a black box.

## Model

For each region, six components are scenario-adjusted, clamped to 0–100,
and combined with fixed weights (identical in `qatra/model.py` and
`js/app.js`, and printed in full in the Twin door):

```text
risk = 0.30·scarcity + 0.20·demand pressure + 0.20·groundwater
     + 0.15·reserve deficit + 0.10·population + 0.05·agriculture
```

- Base components come from the region's illustrative indices
  (supply, demand, groundwater stress, reserve, population pressure,
  agriculture share — see [DATA_SOURCES.md](DATA_SOURCES.md)).
- Scenario levers adjust them linearly: less rain, more demand growth
  and a higher agriculture share raise risk; efficiency gains lower it.
  Exact adjustment terms are in `_adjusted_components` in
  `qatra/model.py`.
- National risk weights regions by population pressure.
- Bands: low <35, moderate <55, high <75, severe ≥75 — the same four
  bands as the map legend.
- The reserve buffer is a synthetic horizon in months,
  `9 × (1 + rain/100) ÷ (1 + demand/100) × (1 + efficiency/200) ×
  (75 ÷ agriculture share)`, clamped to 1–24. It is labelled
  illustrative in its own card title; it is not measured storage.

## Inputs and calibration

National anchor figures are cited public aggregates with source and date:
FAO AQUASTAT (2023) for renewable water per person and sector shares, the
World Bank (2026) for framing, and the Direction générale des barrages
statement of 23 Dec 2026 (dams 42.3%) via Mosaïque FM, reported by
Espace Manager. Regional indices are illustrative relative indices chosen
to reflect the north-to-south rainfall gradient; they are labelled
illustrative wherever they appear and are not official statistics.

## Assumptions

1. Six regions stand in for the country. Individual dams, aquifers,
   transfers and local networks are not modelled.
2. Scenario adjustments are linear and monotonic by construction, so
   direction is trustworthy and magnitude is illustrative.
3. Weights are a stated judgement (scarcity counts most), printed so
   anyone can challenge or re-weight them.
4. Seasonality is not modelled. The index compares scenarios; it does
   not forecast a named month or year.

## What the model is not

- Not an official forecast and not affiliated with any water authority.
- Not an operational tool for dam, irrigation or municipal decisions.
- Not a source of figures for a specific place, dam or season.
- Not a substitute for current bulletins or guidance from Tunisia's
  water authorities. The dam figure shown is dated 23 Dec 2026, not live.

## Safety framing

Only public, aggregate information is used. The project deliberately avoids
sensitive infrastructure detail, site-level operational information and
personal data. Aggregation is a design choice, not a missing feature.

## Checking the work

```bash
python -m unittest discover -s tests -v
python benchmark/scenario_validation.py
```

97 tests cover the model arithmetic, the data anchors and every platform
calculator, including JS/Python formula parity cases. The benchmark is a
scenario sanity sweep (monotonicity and bounds: less rain → higher risk,
more efficiency → lower risk, scores within [0, 100]) — it catches
behaviour regressions, not performance regressions. CI runs both, plus a
secret-pattern scan.

## Limitations, plainly

A weighted index can show *direction and trade-offs* — drier means the
centre and south feel it first; efficiency offsets demand — and that is
the honest claim. It cannot show *where exactly* or *when*. Anyone
needing that answer needs the authorities' data and a hydrological
model, not this twin.

## Platform v2 calculators

Beyond the scenario explorer, QATRA offers small practical calculators —
one per audience. They exist for a simple reason: water is valuable, and a
clear number helps people make a better decision. The Python package
(`qatra/platform.py`) and the dashboard JavaScript implement exactly the
same formulas, and each formula is covered by automated tests.

### Farmers — crop choice (`crop_choice`)

Weekly budget by declared availability: low 18, medium 28, high 40 mm/week.
For each crop (drip irrigation on loam):

```text
need_mm_week = 35 × kc × climate_factor(region) / 0.90
suitability  = clamp(100 − 3×max(0, need − budget) − 5×kc
                     + (supply_index − 50) × 0.1, 0, 100)
verdict      = fits (need ≤ budget) · tight (need ≤ 1.25×budget) · over
m3_week      = need × area_ha × 10
```

`kc` values are rounded FAO-56-style mid-season coefficients;
`climate_factor` derives from the illustrative regional supply index.
A ranking aid for discussion, not an agronomic prescription.

### Households — rainwater, leaks, bill

```text
rainwater:  m3_year = area_m2 × rainfall_mm_year / 1000 × runoff
            runoff: roof 0.85 · paved 0.70 · land 0.35
            tank suggestion = min(m3_year, 30 days of daily need),
            minimum 0.5 m3 whenever anything can be collected
leak check: meter litres/day = (end − start) × 1000 × 24 / hours
            drip litres/day  = drips_per_minute × 0.36  (0.25 ml/drop)
            severity: none <1 · small <10 · serious <50 · major ≥50 L/day
bill:       saved_m3 = monthly_m3 × saving_pct / 100
            money saved = saved_m3 × tariff (user-entered, see below)
            litres/person/day = monthly_m3 × 1000 / (people × 30)
```

The bill estimator's tariff is **entered by the user from their own bill**.
QATRA does not publish or claim an official tariff, and fixed fees or
tariff tiers are not modelled.

### Schools — water audit (`school_audit`)

An audit tool real schools can run with their own numbers:

```text
leak_litres_day = leaking_taps × 30
m3_year_now     = (students × litres_per_student_day + leak_litres_day)
                  × school_days_year / 1000
m3_year_target  = students × target_litres_per_student_day
                  × school_days_year / 1000
```

Defaults (190 school days, 25 → 15 litres/student/day) are starting points
to replace with the school's meter readings. The target assumes leaking
taps are repaired. The spirit is positive: know your number, set a target
together, watch it improve.

### Municipalities and regions

```text
leak_saved       = supply × leak_pct/100 × leak_reduction_pct/100
delivered        = supply × (1 − leak_pct/100)
efficiency_saved = delivered × efficiency_pct/100
people_equivalent = total_saved × 1000 / (100 × 365)
```

The people-equivalent uses a labelled assumption of 100 litres/person/day.
`region_priority_ranking` orders the six illustrative regions by scenario
risk score, highest first — a conversation starter about priorities, not
an official ranking.

### Hotels (`hotel_plan`)

```text
guest_nights_year = rooms × 365 × occupancy_pct/100 × guests_per_room
m3_year = guest_nights_year × litres_per_guest_night / 1000
```

Compared against a target litres-per-guest-night, so a hotel can see what
efficiency is worth in cubic metres per year.

### Limits of the calculators

Inputs are user-entered or illustrative; outputs inherit that honesty.
They size a tank, rank a crop, price a saving and set a school target —
they do not replace a site visit, a meter, an agronomist or the water
authorities' guidance.

### Next level — weather decision, ranked plans, crop economics

```text
weather advice: effective_rain_mm = min(0.80 × forecast_rain_7d, weekly_need)
                (0 below 5 mm forecast); m3 saved = effective × area_ha × 10
today's decision: delay (≥10 mm) · reduce (5–10 mm) · water as planned
                (<5 mm) · no forecast (weather unavailable — dam level
                and crop need only, rain never invented)
crop economics: dinar/m3 = yield_t_ha × price_tnd_t
                ÷ (need_mm_week × 20 weeks × 10)   [farmer's own inputs]
ranked plans:   actions ordered by estimated saving from the user's own
                numbers; a running leak / leaking taps always first;
                enabling actions (meter team, sub-metering) shown last
```

Forecast source: Open-Meteo (CC BY 4.0, free non-commercial use); only the
region's representative-city coordinates are sent. The 80% effective-rain
fraction and the 20-week season are labelled assumptions. Savings in the
ranked plans are estimates; household coefficients (shower 72→42 L,
laundry 50→35 L, garden 4→2.5 L/m²/day, basin washing ≈3% of monthly
use), the school aerator estimate (10% of student use) and the hotel
shares of the target gap (30/20/15/15/10%) are stated in
`qatra/platform.py` and mirrored in `js/platform.js`. Negative savings
are clamped at 0 and flagged when a target sits above current use. The
monthly meter log never leaves the browser (localStorage).
