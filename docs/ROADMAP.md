# QATRA — Roadmap

QATRA exists to help people make better decisions with a valuable resource.
Water understood is water well used: the right crop in the right place, a
leak fixed in time, a school that knows its number, a municipality that
invests where the impact is greatest. This roadmap keeps that purpose in
front of every feature.

## Where we are — platform v2

- Scenario explorer (rainfall, demand, agriculture share, efficiency) over
  six illustrative regions, in English, French and Arabic (RTL).
- Practical calculators for each audience, mirrored exactly between the
  Python package (`qatra/platform.py`) and the dashboard:
  crop choice and irrigation advice for farmers; household saver, leak
  check, rainwater harvesting and a user-tariff bill estimator for families;
  a school water audit for real schools; a municipality plan and regional
  priority ranking; a hotel plan per guest-night.
- Public formulas, public sources, 97 automated tests, MIT licence,
  free static deployment — no server, no database, no API keys.

## Principles that do not change

1. **Positive and practical.** Value the water, improve the decision.
   No fear messaging, no guilt tools.
2. **Honest by construction.** Illustrative indices are labelled
   illustrative; user-entered figures are labelled user-entered; every
   formula can be read and checked.
3. **Public and aggregate only.** No personal data, no sensitive
   infrastructure detail, ever.
4. **Free to run and to reuse.** Static hosting, open licence, trilingual.
5. **Useful before clever.** A tool a school or a farmer actually opens
   beats a feature that only demos well.

## Next — near term

- Live at https://qatra-tn.pages.dev/ (Cloudflare Pages). Next level
  shipped: Today's decision from live Open-Meteo forecast + dated dam
  level, ranked saving plans, optional crop economics, monthly meter
  log — all inside the existing doors, no new clutter.
- Pilot the school audit with a few real schools; simplify whatever they
  find confusing, keep whatever they ask for twice.
- Review the French and Arabic wording with native readers, especially the
  calculator labels.
- Add worked examples (one farm, one home, one school, one municipality)
  so first-time visitors see a finished answer before touching a slider.
- Print-friendly one-page summaries per audience, starting from
  [MINISTRY_ONE_PAGER.md](MINISTRY_ONE_PAGER.md).

## Later — with partners and better public data

- Anchor scenario baselines to newer public aggregate data as it is
  published (FAO AQUASTAT updates, dated dam statements), recording each
  change in [DATA_SOURCES.md](DATA_SOURCES.md).
- Seasonal guidance views (what to plant, store and repair, by season),
  validated with agronomists before publication.
- Municipality comparison view using only figures municipalities choose to
  publish themselves.
- Classroom pack: lesson activities built around the school audit and the
  scenario explorer.
- Accessibility pass: keyboard flow, contrast, and screen-reader labels in
  all three languages.

## Explicit non-goals

- No official forecasts, no operational control, no site-level
  infrastructure information.
- No accounts, no tracking, no personal data collection.
- No paid services, no API keys, no lock-in: if QATRA cannot run free and
  open, the feature does not ship. (Open-Meteo's free non-commercial,
  keyless forecast is the one external call, with attribution.)

## The ask

Feedback and a pilot, not funding: tell us which tools help your audience,
share newer public aggregate data if you can, and let a few schools,
farmers or municipalities try it with their own numbers. See
[MINISTRY_ONE_PAGER.md](MINISTRY_ONE_PAGER.md) (French and Arabic).
