# Swarm 2 Wave 0 Baseline Report

- **Base branch:** `develop`
- **Reference pack commit:** `d5daa29` (`docs/kaksha-reference/` — `README.md`, `tokens.css`, `scs-gap-list.md`, `workflow-all-roles.txt`, `screens/` 156 PNG/HTML files + `INDEX.md`)
- **`docs/workflow-matrix.md` row count:** `42` workflow data rows across 6 sections (`9` Public/SEO, `7` Student Auth/Onboarding, `5` Application/Student Portal, `5` Billing/Payments/Refunds, `5` Faculty/Staff, `11` Admin/Security — verified against commit `ca9135c` / `7f80f97`)
- **UI inventory baseline (`docs/swarm2/ui-inventory-before.json`):**
  - `filesScanned`: `190` (`app/`, `components/`)
  - `filesWithUi`: `82`
  - `forms`: `90`
  - `buttons`: `148`
  - `internalLinks`: `364`
  - Self-diff (`node scripts/ui-inventory.mjs --diff docs/swarm2/ui-inventory-before.json --live`): `0` removals (`exit code 0`)
- **Gate verification on `develop` (`d5daa29`):**
  - `npx tsc --noEmit`: PASS (`0` errors)
  - `npm run lint`: PASS (`0` errors, `15` warnings)
  - `npm run build`: PASS (`vinext build`, Vite `8.0.13`)
  - `node --test --test-concurrency=4 (Get-ChildItem tests\*.mjs)`: PASS (`45/45` passed across `40` test files, `0` failed, `0` skipped, `123.98s`)
