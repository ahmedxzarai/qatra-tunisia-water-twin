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
- **Explore scenarios** — vary rainfall, demand, agriculture share and
  efficiency, and compare what changes. The sector chart follows the
  agriculture lever.
- **Real map, real governorates** — all 24 Tunisian governorates with real
  (simplified) boundaries from geoBoundaries / OpenStreetMap (ODbL),
  grouped into six water regions; select any governorate to read its region.
- **Today's decision (قرار اليوم)** — one line at the top of the Farmer
  door, mirrored in The Twin: live Open-Meteo rain forecast for your
  region, the dated dam level (42.3%, 23 Dec 2026), and your crop's
  need, combined into one concrete decision — delay, reduce, or water
  as planned, with the cubic metres at stake. No forecast, no invented
  rain: the line falls back to the dam level and the crop need.
- **Trilingual, RTL included** — full English, French and Arabic (عربي) interface; Arabic switches the whole dashboard to right-to-left.
- **Read pressure at a glance** — a simple water-stress view that stays
  legible on a phone as well as a desktop.
- **Question the assumptions** — cited figures carry their source and
  date next to them; everything else is labelled illustrative or
  estimate in its own title. Start with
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
  you actually have (weekly budget, suitability score, fits / tight / over —
  and when even the best crop is over budget it is labelled the least
  thirsty option, not a recommendation), `irrigation_advice` by crop, soil,
  region and method, a live Open-Meteo weather line with
  `weather_irrigation_advice` / `today_decision`, and optional
  `crop_economics` (dinar per m³ from your own yield and price — QATRA
  invents no prices).
- **Households** — `household_saver`, `leak_check` (overnight meter test or
  drip count), `rainwater_harvesting` with a tank-size suggestion,
  `bill_estimator` using the tariff from your own bill (blank until you
  enter it — QATRA publishes no official tariff), a saving plan ranked by
  your own numbers (`household_plan`), and a monthly meter log that stays
  in your browser.
- **Schools** — `school_audit`: an audit real schools can run with their own
  numbers — litres per student per day, leaking taps, an annual target and
  the saving it represents — plus a ranked plan (`school_plan`).
- **Municipalities** — `municipality_plan` (what leak reduction plus
  efficiency could save, in m³ and people-equivalent) and
  `region_priority_ranking` under any scenario.
- **Hotels** — `hotel_plan`: water per guest-night now versus a target, the
  cubic metres a year that difference is worth, and a ranked plan
  (`hotel_plan_ranked`).
- **Everyone** — the scenario explorer: rainfall, demand, agriculture share
  and efficiency over six clearly-labelled illustrative regions.

Presenting QATRA to an institution? Start with the institution note in
French and Arabic: [docs/MINISTRY_ONE_PAGER.md](docs/MINISTRY_ONE_PAGER.md). Where the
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

Run the tests (97 tests — model, data and every platform calculator):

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

QATRA is a deliberately small weighted risk-index model — not a
hydrological simulation. Each of the six illustrative regions gets a
risk score from six components, adjusted by the scenario levers and
clamped to 0–100:

```text
risk = 0.30·scarcity + 0.20·demand pressure + 0.20·groundwater
     + 0.15·reserve deficit + 0.10·population + 0.05·agriculture
```

National risk weights the regions by population pressure. The reserve
buffer is a synthetic horizon,
`9 × (1 + rain/100) ÷ (1 + demand/100) × (1 + efficiency/200) ×
(75 ÷ agriculture share)` months, clamped to 1–24 and labelled
illustrative wherever it appears. The same formula runs in
`qatra/model.py` and `js/app.js`, and is printed in full in the Twin
door. Outputs compare scenarios honestly — *wetter versus drier*,
*today versus higher demand* — without pretending to a precision the
inputs do not support. Full assumptions and limits:
[docs/METHODOLOGY.md](docs/METHODOLOGY.md).

<br>

## Data sources

| Source | What it contributes | Licence / reuse |
| --- | --- | --- |
| [FAO AQUASTAT](https://data.apps.fao.org/aquastat) | Country-level water resources, withdrawals and long-run context for Tunisia | CC-BY-4.0 — attribute FAO AQUASTAT |
| World Bank press release, 2026-09-22 | Recent public framing of Tunisia's water challenges and priorities | Public press material — attribute the World Bank; check the release for reuse terms |
| Direction générale des barrages statement, 23 Dec 2026, via Mosaïque FM, reported by [Espace Manager](https://espacemanager.com/barrages-tunisiens-un-taux-de-remplissage-de-423-leau-potable-garantie-pour-lete-2027/) | Dam filling 42.3% (989.63 million m³); North ≈50%, Cap Bon 57%, Centre 9.3% | Public statement reporting — attribute the DG des barrages and the reporting outlet; figure is dated, not live |
| [Open-Meteo](https://open-meteo.com) forecast API | 7-day rain and temperature for the Farmer door weather line and Today's decision | CC BY 4.0 — "Weather data by Open-Meteo.com"; free non-commercial use; only region coordinates are sent |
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
                      institution note (FR/AR), GitHub About copy
```

<br>

<div align="center">

© Ahmed Zarai — see [LICENSE.txt](LICENSE.txt)

</div>
