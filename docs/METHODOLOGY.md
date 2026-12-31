# QATRA — Methodology

QATRA (Tunisia Water Twin) is a small, transparent scenario model. This page
states what it computes, what it assumes, and where it must not be trusted —
so a reader can disagree with it productively.

## Purpose

To make one question explorable: **what happens to Tunisia's water when the
rain changes?** The model connects rainfall, dam storage and demand in a
single stock-and-flow loop, and presents the result as comparable scenario
indices rather than point predictions.

## Model

For each period `t`:

```text
inflow(t)    = base_inflow × (1 + Δrain)
storage(t+1) = clamp(storage(t) + inflow(t) − demand(t) − losses(t),
                     0, capacity)
supply(t)    = available release from storage and inflow
stress(t)    = demand(t) / max(supply(t), ε)
```

- `Δrain` is the user-selected rainfall change relative to a baseline
  (for example −30% … +30%).
- `storage` is bounded below by empty and above by capacity; water that
  cannot be stored is not carried forward.
- `stress` above 1 means demand exceeds modelled supply in that period;
  below 1 means supply covers demand with room to spare.
- Displayed outputs are normalised indices (typically 0–100) so scenarios
  are comparable without implying false precision.

## Inputs and calibration

Baseline magnitudes are informed by public, aggregate sources listed in
[DATA_SOURCES.md](DATA_SOURCES.md): FAO AQUASTAT country context, the World
Bank press release of 2026-09-22, and ONAGRI dam-bulletin reporting via
EcoloMag. Where a public aggregate figure exists, it anchors the baseline;
where it does not, a round, stated assumption is used and labelled as such
in the dashboard.

## Assumptions

1. One aggregated storage stock represents the system. Individual dams,
   aquifers, transfers and local networks are not modelled separately.
2. Rainfall scales inflow proportionally. Real runoff is non-linear and
   depends on soil, timing and intensity; that detail is out of scope.
3. Demand follows the selected scenario path; price, policy and behaviour
   responses are represented only through the demand control itself.
4. Losses are a simple proportional term, not a network simulation.
5. Seasonality is illustrative. The model compares scenarios under the
   same seasonal shape; it does not forecast a named month or year.

## What the model is not

- Not an official forecast and not affiliated with any water authority.
- Not an operational tool for dam, irrigation or municipal decisions.
- Not a source of figures for a specific place, dam or season.
- Not a substitute for current bulletins from ONAGRI or guidance from
  Tunisia's water authorities.

## Safety framing

Only public, aggregate information is used. The project deliberately avoids
sensitive infrastructure detail, site-level operational information and
personal data. Aggregation is a design choice, not a missing feature.

## Checking the work

```bash
python -m unittest discover -s tests -v
```

Tests cover the model arithmetic (bounds, clamping, stress behaviour) and
dashboard invariants. A benchmark script, when present, is run in CI to
catch accidental performance regressions in the scenario computation.
Continuous integration also scans the repository for secret-like patterns.

## Limitations, plainly

A single-stock model can show *direction and trade-offs* — drier means
storage drains sooner; higher demand means stress arrives earlier — and that
is the honest claim. It cannot show *where* or *exactly when*. Anyone
needing that answer needs the authorities' data and a hydrological model,
not this twin.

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
