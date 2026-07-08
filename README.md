# Structural-engineering PWA suite

A set of small, **separate, offline-capable Progressive Web Apps** (one per domain),
each installable to a phone home screen. The suite currently ships:

- **`apps/concrete/`** — EC2 (BS EN 1992-1-1, UK NA) preliminary RC design: beam, column,
  slab/wall, and anchorage/lap lengths. Each sizing page ends with a "still to do" checklist
  and can export its inputs + results as JSON.
- **`apps/lookups/`** — unit converter, bar tables, concrete/steel material properties, and
  cover/exposure & spacing reference data.
- **`apps/analysis/`** — simply supported beam analysis: reactions, SFD/BMD diagrams and
  deflection for UDL / point loads.
- **`apps/beamcalc/`** — Tedds-style RC beam calculation document: EC0 load combinations
  (UDL + point loads, optional self-weight), elastic analysis with diagrams, then ULS
  flexure & shear, SLS deflection (span/depth, Cl. 7.4.2) and crack control (Table 7.3N)
  to EC2 — rendered as a flowing calc sheet with clause references in the margin,
  PASS/FAIL banners, a project-info header, and a print (A4) / JSON export.

Steel, connections, analysis, etc. can be added later as new folders under `apps/` on the
same platform.

## Architecture

```
core/        Canonical shared source — EDIT HERE ONLY
  lib/       units, rebar, materials, ec2 (calc engine), result (export schema)
  ui/        router, app shell + DOM helpers, styles
  pwa/       service-worker + manifest templates
apps/<name>/ One installable PWA: index.html, app.js, pages/, app.config.json
             vendor/ (copied from core/), manifest.webmanifest + sw.js (generated)
scripts/     sync-core.mjs, build-icons.mjs
test/        run.mjs — Node tests for the calc engine
```

The calc engine (`core/lib/ec2.js`) is pure: each function takes a plain inputs object and
returns `{ values, records, checks }`, so the same logic drives the UI, the Node tests, and
the JSON export (`core/lib/result.js`, schema `calcresult/1`) intended for a future Python
adapter into the Excel pipeline.

Engineering formulas are ported from `../examples/` (rc_beam, rc_column, rc_roadbay) and
`../resources/rebar.py`; anchorage/laps are implemented from EC2 Cl. 8.4–8.7 and verified
against `../standards/en.1992.1.1.2004.pdf` (Exp 8.2, 8.3, 8.4–8.7, 8.10–8.11, Tables 8.2/8.3).

## Workflow

Edit shared logic only in `core/`. After any change to `core/` or to an app:

```bash
node scripts/build-icons.mjs   # regenerate per-app PNG icons (only if config/icon changed)
node scripts/sync-core.mjs     # copy core/ -> each app's vendor/, regenerate manifest + sw.js
node test/run.mjs              # validate the calc engine
```

`sync-core.mjs` content-hashes each app's assets into the service-worker cache name, so the
SW updates automatically when anything changes.

## Run / preview locally

```bash
python3 -m http.server --directory apps/concrete 8733   # then open http://localhost:8733
python3 -m http.server --directory apps/lookups  8732
```

(Or use the `concrete` / `lookups` configs in `../.claude/launch.json`.)

## Install on a phone

Service workers require HTTPS (localhost is exempt). Publish `apps/` over HTTPS — GitHub Pages
is the simplest free option — then on the phone open each app's URL once and "Add to Home
Screen". Each app installs as a separate icon and works fully offline thereafter.
