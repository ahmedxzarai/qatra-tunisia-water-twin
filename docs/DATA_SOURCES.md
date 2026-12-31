# QATRA — Data Sources

Every external input to QATRA is public and aggregate. This page records
where it came from and how it may be reused, so attribution travels with
the numbers.

## Sources

| Source | Used for | Licence / reuse | Attribution |
| --- | --- | --- | --- |
| FAO AQUASTAT — https://data.apps.fao.org/aquastat | Tunisia country context: renewable water resources, withdrawals by sector, long-run averages | CC-BY-4.0 | "Source: FAO AQUASTAT" with a link to the database |
| World Bank press release, 2026-09-22 | Recent public framing of Tunisia's water challenges, priorities and programme context | Public press material; check the release itself for reuse terms | "Source: World Bank press release, 2026-09-22" |
| Direction générale des barrages statement, 23 Dec 2026, via Mosaïque FM, reported by Espace Manager — https://espacemanager.com/barrages-tunisiens-un-taux-de-remplissage-de-423-leau-potable-garantie-pour-lete-2027/ | Dam filling 42.3% (989.63 million m³) on 23 Dec 2026; North ≈50%, Cap Bon 57%, Centre 9.3% | Public statement reporting; the figure is dated, never presented as live | "Direction générale des barrages, 23 Dec 2026, via Mosaïque FM (Espace Manager)" |
| Open-Meteo forecast API — https://open-meteo.com | 7-day rain and temperature forecast for the Farmer door weather line and Today's decision; representative city per region (Béja, Tunis, Nabeul, Kairouan, Sousse, Gabès) | CC BY 4.0; free non-commercial use; only region coordinates are sent, no personal data | "Weather data by Open-Meteo.com" |
| geoBoundaries gbOpen TUN ADM1 — https://www.geoboundaries.org/api/current/gbOpen/TUN/ADM1/ | Real boundaries of Tunisia's 24 governorates for the dashboard map | Open Data Commons Open Database License 1.0 (ODbL); source OpenStreetMap (via Wambacher) | "© OpenStreetMap contributors, via geoBoundaries" |

## Map boundaries — licence and derivation

Verified against the geoBoundaries API on 2026-12-31: TUN ADM1 has 24
units (the governorates), `boundaryLicense` is the Open Data Commons Open
Database License 1.0, `boundarySource` is OpenStreetMap (Wambacher), and
`licenseSource` is https://www.openstreetmap.org/copyright.

QATRA's map is a **derivative** of that geometry: Douglas–Peucker
simplification (tolerance 0.008°, ≈0.9 km), coordinates rounded to 4
decimals, projected to SVG. Under the ODbL share-alike terms the derived
geometry — `js/governorates.js` paths and
`data/tunisia_governorates.geojson` — remains available under ODbL 1.0
with attribution to © OpenStreetMap contributors and geoBoundaries. This
does not change the licence of QATRA's own code (MIT, see LICENSE.txt).
Regenerate with `scripts/build_governorate_map.py`.

The boundaries are real governorate boundaries, simplified for the web —
not survey-grade, and their presence implies no official endorsement.
Governorates are grouped into QATRA's six illustrative water regions
(Northwest 4, Greater Tunis 4, Cap Bon & Northeast 3, Centre-West 3,
Sahel 4, South 6); the risk colours are the region's illustrative index,
not a governorate statistic.

## How the sources are used

- **Anchoring, not copying.** Public aggregate figures set the baseline
  scale of the scenario model (see [METHODOLOGY.md](METHODOLOGY.md)).
  QATRA does not republish source datasets wholesale.
- **Illustrative outputs.** Scenario results are computed, normalised
  indices. They are QATRA's own illustrative output, not figures issued by
  FAO, the World Bank or the Direction générale des barrages, and must not be attributed to
  them.
- **No endorsement.** Use of these sources does not imply endorsement of
  QATRA by any of the organisations named.

## Refreshing the inputs

1. Re-check FAO AQUASTAT for updated Tunisia country figures and note the
   access date.
2. Read the latest public dam statement reporting (Direction générale des
   barrages via press) for current aggregate storage context, and date it,
   before changing any baseline. Never present a dated figure as live.
3. If a baseline changes, record the old value, new value, source and date
   in the commit message so the change is auditable.

## What is deliberately not used

No personal data, no site-level operational detail, and no non-public
infrastructure information. If a future source cannot be described on this
page with a public link and a clear licence, it does not enter the project.

## Platform v2 calculators — inputs and assumptions

The v2 calculators add no new external datasets. Their inputs are either
user-entered or stated assumptions, recorded here so attribution and
honesty travel together:

| Input | Origin | Note |
| --- | --- | --- |
| Crop coefficients `kc` | FAO-56-style mid-season values, rounded | Educational; check local crop stage and weather |
| Runoff coefficients (roof 0.85, paved 0.70, land 0.35) | Common rainwater-harvesting planning values | Stated assumption, adjustable by surface choice |
| Leaking tap ≈ 30 L/day; drip drop ≈ 0.25 ml | Stated planning assumptions | Same assumption in the household saver and the school audit |
| Bill tariff (TND/m³) | **User-entered** from their own bill | QATRA publishes no official tariff; fixed fees and tiers are not modelled |
| School defaults (190 days, 25 → 15 L/student/day) | Stated starting points | Schools replace them with their own meter readings |
| People-equivalent at 100 L/person/day | Labelled assumption | Used only to express municipal savings in human terms |
| Regional indices in crop choice / priority ranking | Illustrative relative indices (see above) | Not official governorate statistics |
| Effective rain = 80% of forecast; 20-week season for dinar/m³ | Stated assumptions | Labelled estimate wherever shown |
| Crop yield and price for dinar/m³ | **User-entered** by the farmer | QATRA invents no prices |
| Ranked-plan coefficients (shower/laundry/garden, aerators 10%, hotel gap shares) | Stated planning assumptions in `qatra/platform.py` | Savings labelled estimates |
| Monthly meter readings | **User-entered**, stored in the browser only (localStorage) | Never sent anywhere |

Formulas: [METHODOLOGY.md](METHODOLOGY.md). Presentation note for
institutions: [MINISTRY_ONE_PAGER.md](MINISTRY_ONE_PAGER.md). Direction of
travel: [ROADMAP.md](ROADMAP.md).
