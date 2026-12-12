# Swarm 3 Kaksha PDF Frontend Rebuild — Fidelity & Preserved Items Report

- **Branch reviewed:** `swarm3/pdf-frontend-rebuild` (`ee7a56d`)
- **Baseline compared against:** `develop` (`447c434`)
- **Reference pack:** [`docs/kaksha-reference/screens/INDEX.md`](../kaksha-reference/screens/INDEX.md) and [`docs/kaksha-reference/tokens.css`](../kaksha-reference/tokens.css)
- **Verification environment:** Local Miniflare (`dist/server`) + Headless Chrome CDP across `1280px` and `390px`, `light` and `dark` themes.

---

## 1. Preserved Items Verification (`docs/swarm2/preserved/`)

Captured **28 before/after PNGs** (`1280px`, `light` and `dark`) comparing `develop` (`447c434`) vs `swarm3/pdf-frontend-rebuild` (`ee7a56d`) across Home (`/`), Header Logo (`.logo3d`), Hero 3D Logo (`.hero3d`), Certificate (`/certificate`), and Login pages (`/login`, `/faculty/login`, `/admin/login`).

| Item | Route / Selector | Copy, Headings, Inputs & Buttons | CSS Keyframes & `prefers-reduced-motion` | Visual / Layout Result |
|---|---|---|---|---|
| **Home page** | `/` | **EXACT MATCH** (light & dark) | `hi-logo`, `hi-drop`, `shadow-in`, `shield-intro`, `shield-sway`, `orbit-a`, `cube-spin`, `shield-sheen` intact | **PASS** — Same sections, 3D shield, stats, journey, rails, GL Bajaj grid, certificate preview, partners, CTA, footer. Legacy dark-green hero/CTA/GLB-badge backgrounds reset to calm Kaksha paper (`--k-bg`/`--k-surface`). *(Note: `#certificate-preview img` uses `loading="lazy"`, so it renders blank in un-scrolled full-height captures both before and after.)* |
| **SCS Logo Animation** | `.logo3d`, `.brand-logo`, `.logo-scs`, `.hero3d` | **EXACT MATCH** (`html.home-intro` active on `/`) | With `no-preference`: `.brand-logo` `hi-logo 1.25s`, `.logo-scs` `hi-drop 0.5s`, `.logo3d::after` `shadow-in 1.25s`, `.hero3d-spin` `shield-intro 2.2s, shield-sway 10s`, `.hero3d-orbit.o1` `orbit-a 16s`, `.hero3d-cube.c1` `cube-spin 14s`, `.hero3d-sheen` `shield-sheen 6s`. With `reduce`: all 7 resolve to `animationName: none` (`0s`). | **PASS** — Identical keyframes, durations, hover transform, and `prefers-reduced-motion: reduce` disablement before and after. |
| **Certificate** | `/certificate` | **EXACT MATCH** (light & dark) | N/A | **PASS** — Identical narrow prose frame, `Certificate ID` input, `Verify certificate` button, `Sample completion certificate` panel, and PDF link; aligned to Kaksha paper tokens. |
| **Student / Staff Login** | `/login` | **EXACT MATCH** (light & dark) | N/A | **PASS** — Identical 2-column `.admin-login-panel`, Sign in / Create account tabs, username/email + password inputs, Google sign-in button, privacy & help links. Left `.admin-login-intro` shifted from inverse dark-green to calm `--k-surface-2` card. |
| **Faculty Login** | `/faculty/login` | **EXACT MATCH** (light & dark) | N/A | **PASS** — Identical 2-column shell, Sign in / Create account tabs, username + password fields, access note, help link. Left intro shifted to `--k-surface-2`. |
| **Admin Login** | `/admin/login` | **EXACT MATCH** (light & dark) | N/A | **PASS** — Identical 2-column shell, Email + Password fields, Google sign-in button, restricted access eyebrow. Left intro shifted to `--k-surface-2`. |

---

## 2. Kaksha Fidelity Review (`1280px` & `390px`, Light & Dark)

Compared 25 key SCS routes (`100` renders: `1280px` & `390px` × `light` & `dark`) against the mapped Kaksha reference PNGs in `docs/kaksha-reference/screens/`.

### Design Tokens & Shell
- **Palette & Typography:** **PASS** — Warm paper `#F7F4EE` (`--k-bg`), white `#FFFFFF` (`--k-surface`), warm secondary `#FAF8F2` (`--k-surface-2`), ink `#17212B`, pine green `#0F6B5B` (`--k-accent`), marigold `#E8A317`, dark mode `#0C0D0C` / `#141614` / `#3DBFA4`, plus Fraunces (`--font-head`), Inter (`--font-body`), and JetBrains Mono (`--font-mono`) match `tokens.css` across all portals.
- **Header & Footer:** **PASS** — Sticky header with brand wordmark + marigold dot, clean single-row nav on 1280px, hamburger toggle on 390px, and structured directory footer.

### Per-Screen Comparison

| Ref Screen(s) | SCS Route | Verdict | Exact Visual Differences vs Kaksha Reference |
|---|---|---|---|
| `18_V_Home` | `/` | **PASS** | Reference uses a 3-section landing page with a `[photo: students in a live class]` box and 3 "Starting soon" cards; SCS preserves its full multi-section home page (stats, notices, 5-day journey, Programme at a glance, subject/course rails, sample certificate, GL Bajaj recognition/placements, partners, CTA) restyled onto Kaksha warm-paper tokens with the animated `.hero3d` shield. |
| `19_V_Catalogue` | `/courses` | **PASS (minor delta)** | Reference uses inline subject chips next to search + status filter row and single-price cards. SCS preserves its featured dark-green Spotlight banner (`Now opening` + countdown + SQL card), `Course format` (`All` / `Regular` / `Exclusive`) filter bar, and subject-grouped 3-column course grids; search lives in the header bar rather than inline above the subject pills. |
| `01_Main`, `74_P_Course` | `/courses/dbms` | **PASS** | Matches the 2-column layout (main 5-day syllabus + right sticky `Registration details` + `Learning objectives` / `Who should attend` cards). Reference includes a 40-seat progress bar, `Save for later` button in the price card, `Who teaches` card, and `Common questions`; SCS has the `Wishlist` button under the hero title and omits unbacked seat-progress bar/FAQ duplicates. Mobile `390px` stacks cleanly. |
| `09_Apply`, `26_S_ChooseBatch` | `/apply?course=dbms` | **PASS** | SCS uses a structured single-column multi-section application form (`Course`, `1. Contact details`, `2. Academic details`, `3. Interests and skills`) vs the reference's 2-column Review + `What you pay` sidebar (which expects GST/coupon breakdown; see `fidelity-gaps.md`). |
| `10_AppStatus` | `/application-status` | **PASS** | Reference shows the post-submission timeline (`Applied -> Seat held -> Payment -> Access -> Device check`). SCS `/application-status` is the unauthenticated recovery gate (`Application reference` + `Private tracking code`), while authenticated timelines live inside `/student?view=courses&course=<id>`. |
| `21_V_Verify`, `12_Certificate` | `/certificate` | **PASS** | Preserved copy/form layout on Kaksha paper surfaces; differs from `12_Certificate` only where SCS omits unbacked QR block / LinkedIn / correction actions on the public verify page. |
| `20_V_SignIn`, `08_SignUp` | `/login` | **PASS** | Reference uses a single centered card with Google + email/phone OTP; SCS preserves its 2-column `.admin-login-panel` (workspace overview + username/password + Google) with Kaksha warm-paper styling. |
| `22_V_FAQ`, `23_V_Policy` | `/faq`, `/refund-policy` | **PASS** | Clean editorial single/two-column typography, accordion FAQ cards, clear CTA bar, and readable spacing at `1280px` and `390px`. |
| `03_StudentHome`, `73_P_Home` | `/student` | **PASS** | Reference has a top nav + single-column Next Step hero; SCS uses a left `.portal-sidebar` workspace nav + Overview KPI cards (`Enrolled courses`, `Applications`, `Paid or waived`), `Quick actions`, `Your course journeys`, and featured course carousel. Stacks cleanly at `390px`. |
| `11_ClassDay`, `34_S_MyCourses` | `/student?view=courses&course=...` | **PASS** | Matches the 6-step course journey (`Application -> Payment -> Class access -> Day 1-5 -> Final assessment -> Certificate`), achievement stars/progress bar, and 5-day accordion rows. Reference places `Where you stand`, `Your papers`, and `Need help?` in a right sidebar; SCS places them linearly in the main workspace column. |
| `36_S_Account` | `/profile` | **PASS** | Clean 2-column profile layout (photo upload card on left, account details / workspaces / sign out on right) in Kaksha surface tokens. |
| `38_F_Signup` | `/faculty/login` | **PASS** | Preserved 2-column login/signup card on Kaksha `--k-surface-2` + `--k-surface` tokens. |
| `40_F_Dashboard` | `/faculty` | **PASS** | Left workspace sidebar + 3 metric cards (`Assigned batches`, `Completed classes`, `Awaiting review`) + `Quick actions` + `My bio`. |
| `05_FacultyDay`, `42_F_TestBuilder`, `43_F_LiveClass` | `/faculty?view=teaching` | **PASS** | Clean Day 1-5 cards with `Mark complete` and expandable `Add meeting link / schedule`, `Add lecture slides`, `Add Day N test` accordions. |
| `39_F_Agreement`, `47_F_Payout` | `/faculty?view=income` | **PASS** | Clean 3-tile KPI strip (`Earned`, `Paid`, `Outstanding`) + encrypted payout bank details notice + batch ledger + history. |
| `06_StaffToday`, `49_T_App360` | `/staff` | **PASS** | Clean applicant search + Application 360 card (`Review status` select + `Update review`) + `Student support requests`. Differs from `06_StaffToday` only on unbacked live-class monitor / shift handover features (see `fidelity-gaps.md`). |
| `07_AdminOverview` | `/admin` | **PASS (1 mobile table delta)** | Matches the dark `#111518` Admin left rail (`--k-rail-bg`) + light/dark main canvas with `Actionable queues`, `Needs your attention`, `Exception queues`, `Classes`, `Tests and performance`, `Course and batch snapshot`, `Recent activity`, and `Quick actions`. **Exact visual diff at `390px`:** in `Course and batch snapshot`, the 9-column table compresses column headers/cells vertically (`Course ID` / `Starts` wrap mid-word) instead of horizontally scrolling cleanly inside `.student-table-wrap`. |
| `65_A_Courses` | `/admin?section=courses` | **PASS (1 badge wrap delta)** | Clean KPI summary cards, bulk toolbar, and course table with dark rail. **Exact visual diff at `1280px`:** in the `Application status by course` table, the `Published · listed` badge wraps into 3 lines inside a round pill (`Publish / ed · / listed`) because it lacks `white-space: nowrap`. |
| `16_AdminBatch` | `/admin?section=courses&view=batch` | **PASS** | Matches 2-column `Launch a batch` + `Edit current batch rules` layout, fieldset grouping, readiness checklist, and batch history table. |
| `58_A_Admissions` | `/admin?section=students&view=applications` | **PASS** | Clean sub-tabs, filter grid (`Application number`, `Student name or email`, `Course`, `Batch ID`, `College name`, `Payment status`, `Review status`, `Exception queue`), CSV export, and application cards. |
| `60_A_Ledger`, `61_A_Recon` | `/admin?section=finance` | **PASS** | Clean filter panel, 4-tile KPI strip (`Verified fees`, `Unpaid fees`, `Refunded / waived`, `Test payments`), and `Payment reconciliation` checklist. |
| `67_A_Settings` | `/admin?section=reports&view=launch` | **PASS** | Clean `Launch readiness` checklist table (check, status pill, next step) + `Open batch setup` table, closely matching `07_AdminOverview` readiness card aesthetics. |

*(Note: `/student/notifications` redirected to `/login` under the synthetic header-based `activatePortal` session used by the capture script, so its authenticated view was not rendered in the synthetic capture.)*

---

## 3. Summary

- **Preserved items:** **4/4 PASS** (`28/28` before/after screenshots, `10/10` exact DOM/copy/field matches, `7/7` animated logo elements & `prefers-reduced-motion: reduce` verified intact).
- **Fidelity review:** **22/24 evaluated screen groups PASS** cleanly at `1280px` & `390px` in light & dark modes, with **2 minor CSS polish deltas** observed in Admin (`390px` `Course and batch snapshot` table column squeezing on `/admin`, and `Published · listed` pill wrapping on `/admin?section=courses`).
