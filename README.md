<div align="center">

# QATRA

### Tunisia Water Twin

<img src="assets/badges/python.svg" alt="Python 3">
<img src="assets/badges/dashboard.svg" alt="Static dashboard">
<img src="assets/badges/data.svg" alt="Open data sources">
<img src="assets/badges/status.svg" alt="Educational status">
<img src="assets/badges/licence.svg" alt="MIT licence">

## What happens to Tunisia's water when the rain changes?

**A small, open, explorable twin of a big question — rainfall, dam storage and demand, made visible.**

</div>

<br>

QATRA turns public, aggregate water data into an interactive scenario you can
move with your own hands. Shift the rain, watch storage respond, and see where
pressure builds first. It is built for curiosity with consequences: a farmer
thinking about a season, a household thinking about a summer, a municipality
thinking about priorities, and a student who wants the system — not just the
headline — to make sense.

> **Live demo:** [qatra-tn.pages.dev](https://qatra-tn.pages.dev/) —
> Arabic opens directly at [qatra-tn.pages.dev/#ar](https://qatra-tn.pages.dev/#ar).

<br>

## What you can do

- **Choose your door** — the front page presents QATRA, then a menu opens
  one door at a time: The Twin, Farmer+, Household+, Municipality, School,
  Hotel, Method. Nobody scrolls the whole platform to find their tool;
  a sticky menu switches doors from anywhere.
- **Explore scenarios** — vary rainfall and demand, and compare what changes.
- **Real map, real governorates** — all 24 Tunisian governorates with real
  (simplified) boundaries from geoBoundaries / OpenStreetMap (ODbL),
  grouped into six water regions; select any governorate to read its region.
- **See storage, not just weather** — follow how dam storage buffers a dry
  spell, and where that buffer runs thin.
- **Trilingual, RTL included** — full English, French and Arabic (عربي) interface; Arabic switches the whole dashboard to right-to-left.
- **Read pressure at a glance** — a simple water-stress view that stays
  legible on a phone as well as a desktop.
- **Question the assumptions** — every number is traceable to a stated source
  or a stated simplification. Start with
  [docs/METHODOLOGY.md](docs/METHODOLOGY.md) and
  [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).


## Why QATRA exists

Water is valuable — and a clear number turns that value into a better
decision. The right crop in the right place. A leak fixed the week it
starts. A school that knows its consumption and watches it improve. A
municipality that invests where the impact is greatest. QATRA is built for
that: understanding first, then acting with confidence, in English, French
and Arabic.

<br>

## Platform v2 — a tool for every audience

The same formulas run in the dashboard and in the Python package
(`qatra/platform.py`), so what you move on screen is what the model
computes:

- **Farmers** — `crop_choice`: rank crops for your region against the water
  you actually have (weekly budget, suitability score, fits / tight / over),
  plus `irrigation_advice` by crop, soil, region and method.
- **Households** — `household_saver`, `leak_check` (overnight meter test or
  drip count), `rainwater_harvesting` with a tank-size suggestion, and
  `bill_estimator` using the tariff from your own bill (user-entered —
  QATRA publishes no official tariff).
- **Schools** — `school_audit`: an audit real schools can run with their own
  numbers — litres per student per day, leaking taps, an annual target and
  the saving it represents.
- **Municipalities** — `municipality_plan` (what leak reduction plus
  efficiency could save, in m³ and people-equivalent) and
  `region_priority_ranking` under any scenario.
- **Hotels** — `hotel_plan`: water per guest-night now versus a target, and
  the cubic metres a year that difference is worth.
- **Everyone** — the scenario explorer: rainfall, demand, agriculture share
  and efficiency over six clearly-labelled illustrative regions.

Presenting QATRA to an institution? Start with the one-pager in French and
Arabic: [docs/MINISTRY_ONE_PAGER.md](docs/MINISTRY_ONE_PAGER.md). Where the
project is heading: [docs/ROADMAP.md](docs/ROADMAP.md).

<br>

## How to run

Open the dashboard directly:

```text
index.html
```

Or serve it locally (recommended, so every asset loads exactly as published):

```bash
python -m http.server 8000
# then open http://localhost:8000
```

Run the tests (85 tests — model, data and every platform calculator):

```bash
python -m unittest discover -s tests -v
```

Optionally, run the static site in a container:

```bash
docker build -t qatra .
docker run --rm -p 8000:8000 qatra
```

<br>

## Architecture

Public data enters on the left. A small Python model and a static dashboard
share the same scenario logic in the middle, so what you move on screen is
what the model computes. The scenario engine turns rainfall, storage and
demand assumptions into views people can actually discuss.

<div align="center">

<img src="assets/figures/architecture.svg" alt="QATRA architecture: open data feeds a Python model and static dashboard, whose scenario engine serves farmers, households, municipalities and students" width="640">

*What to see: one flow, left to right — open data, a transparent model, a
scenario engine, and the people the answers are for.*

</div>

<br>

## The scenario model, in one breath

QATRA is a deliberately small stock-and-flow model. Storage carries over from
one period to the next; rainfall scales inflow; demand and losses draw storage
down; capacity caps what can be held:

```text
inflow(t)   = base_inflow × (1 + Δrain)
storage(t+1) = clamp(storage(t) + inflow(t) − demand(t) − losses(t),
                     0, capacity)
stress(t)    = demand(t) / max(supply(t), ε)
```

Outputs are shown as normalised, illustrative indices so scenarios can be
compared honestly — *wetter versus drier*, *today versus higher demand* —
without pretending to a precision the inputs do not support. The full
assumptions, units and limits are in
[docs/METHODOLOGY.md](docs/METHODOLOGY.md).

<br>

## Data sources

| Source | What it contributes | Licence / reuse |
| --- | --- | --- |
| [FAO AQUASTAT](https://data.apps.fao.org/aquastat) | Country-level water resources, withdrawals and long-run context for Tunisia | CC-BY-4.0 — attribute FAO AQUASTAT |
| World Bank press release, 2026-09-22 | Recent public framing of Tunisia's water challenges and priorities | Public press material — attribute the World Bank; check the release for reuse terms |
| ONAGRI dam bulletin, via EcoloMag | Reported dam-storage levels and seasonal bulletin context | Public bulletin reporting — attribute ONAGRI / EcoloMag; verify reuse terms with the publisher |
| [geoBoundaries](https://www.geoboundaries.org) gbOpen TUN ADM1 (OpenStreetMap contributors) | Real boundaries of Tunisia's 24 governorates, simplified for the web map | ODbL 1.0 — © OpenStreetMap contributors; geometry stays ODbL (code is MIT) |

Details, access notes and attribution wording:
[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

<br>

## Scope — read this before quoting a number

QATRA is **synthetic, illustrative and educational**. It is a thinking tool
for exploring how rainfall, storage and demand interact — **not** an official
forecast, not an operational water-management system, and not a substitute
for guidance from Tunisia's water authorities. Scenario outputs compare
assumptions; they do not predict a specific dam, town or season.

The project uses only **public, aggregate** information. It contains no
sensitive infrastructure detail, no personal data, and nothing that should be
used to plan around real water infrastructure.

<br>

## Repository guide

```text
index.html            static dashboard entry point
css/  js/             dashboard styles and scenario logic
qatra/  data/         Python model and public aggregate inputs
tests/  benchmark/    model checks and scenario benchmark
assets/figures/       architecture figure
assets/badges/        local README badges
docs/                 methodology, data sources, roadmap,
                      ministry one-pager (FR/AR), GitHub About copy
```

<br>

<div align="center">

© Ahmed Zarai — see [LICENSE.txt](LICENSE.txt)

</div>
