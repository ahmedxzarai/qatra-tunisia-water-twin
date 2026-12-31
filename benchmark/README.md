# QATRA benchmark — scenario validation

`scenario_validation.py` sweeps the synthetic scenario engine and checks it
behaves sensibly. It is a model-sanity benchmark, not a validation against
official outcomes: QATRA is an educational synthetic scenario model built
from public aggregate open data, and its regional indices are illustrative
relative indices, not official governorate statistics.

## Run

```bash
python3 benchmark/scenario_validation.py
```

No external dependencies (Python 3 standard library only).
Exit code `0` means every check passed; `1` means at least one failed.

## What it checks

- **Rainfall monotonicity** — sweeping rainfall change from −50% to +30%
  strictly lowers national risk, and every region is riskier at −30% rain
  than at +20%.
- **Efficiency monotonicity** — sweeping efficiency gain from 0% to 60%
  strictly lowers national risk.
- **Demand monotonicity** — demand growth from 0% to 60% strictly raises risk.
- **Agriculture share** — a higher agriculture share of withdrawal
  (40% → 95%) strictly raises risk.
- **Reserve projection** — synthetic reserve months are lower in a dry
  scenario than at baseline, and higher with efficiency gains.
- **Bounds** — at extreme inputs every regional/national score stays in
  [0, 100] and reserve months stay in [1, 24].

The script prints each sweep so a human can eyeball the shape of the model,
then a PASS/FAIL line per check and a final summary.
