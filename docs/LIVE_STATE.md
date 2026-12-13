# Live vs GitHub (read before publishing)

Last checked 2026-12-13: production is **v174**. It contains work that is NOT in GitHub `develop`:

- `/faculty?view=proposals` — Abhishek's in-portal Course Submission Form (upload completed PDF / fill online) and attachment controls. Published straight to Sites.

Rules until that source is committed to `develop`:

- Never publish the exact `develop` tree: it would remove the v174 faculty form.
- Do not edit `app/faculty/` (page, guidelines) in `develop`.
- Any release must be applied on top of the live v174 tree, leaving `app/faculty/` untouched.

Course length is per course (`lib/duration.ts`, `Course.duration`). Do not promise "5 days / 15 hours" in public text.
The home headline comes from site content in the database (edit it in admin), not from code.
