# Short Course Studio — 5-Day Course Format & Assessment Guide

This document describes the course structure, delivery, assessment flow, and certificate verification implemented in Short Course Studio (`lib/courses.ts`, `lib/programme.ts`, `lib/assessments.ts`, `lib/admin-controls.ts`, `lib/ids.ts`, and `LAUNCH.md`).

## 1. Five-Day / 15-Hour Format

Every course in the Short Course Studio catalogue follows a **5-day, 15-hour** practical format:

- **Schedule:** 5 sessions (Day 1 through Day 5), 3 hours per session (15 hours total), scheduled in India Standard Time (IST) via **Admin → Classes → Timetable & recordings**.
- **Structure per day:** Each day pairs a **lecture topic** with a **guided practical exercise**, culminating in a Day 5 mini-project or integrated exercise.
- **Default fee:** `₹2,500` (`250000` paise in `lib/courses.ts`), configurable per batch by an administrator in **Admin → Courses → Fees, deadlines & batches**. GL Bajaj students with an admin-verified college ID receive fee waivers (`₹0` / `payment_state = 'waived'`).

## 2. Regular vs. Exclusive Courses

The catalogue (`lib/courses.ts`) spans six subject tracks:
`Data Analytics`, `Database Management Systems`, `Computer Networks`, `Computer Organisation & Architecture`, `Theory of Computation`, and `C Programming`.

- **Regular courses:** Individual five-day courses covering one module in depth (for example, `Python for Data Analytics`, `Database Design & SQL Foundations`, `Networking Fundamentals`). Regular tracks contain five separate module courses each, with independent batches, applications, and fees.
- **Exclusive courses:** Intensive 15-hour courses (`exclusive: true`) that condense all five modules of a track into a single five-day programme taught by one instructor, with **one application and one fee**:
  - **C Programming (`c-by-horesh-sir`):** Condenses all five C Programming day modules (*C Programming Foundations*, *Arrays & Strings in C*, *Pointers & Dynamic Memory in C*, *Structures & File Handling in C*, and *Data Structures & Algorithms in C*) into one five-day course. Individual C day slugs are reference day plans only; applications always target `c-by-horesh-sir`.
  - **Faculty-led track exclusives (`lib/faculty-templates.ts`):** Track-level intensives combining the five modules of a regular track into one 15-hour course. An exclusive batch requires an assigned instructor before applications can open.
- **Public instructor anonymity (`publicCourseTitle` in `lib/programme.ts`):** Public course cards, catalogue listings, and promotional banners on `/courses` display course titles without instructor names or portraits while keeping instructor assignments internally for admin and faculty workflows.

## 3. Live Classes, Recordings, and Materials

Class delivery is configured independently per `(slug, batch)` in `class_sessions` and `batch_learning_material`:

- **Live online classes:** Delivered via external HTTPS meeting links such as **Cisco Webex** (`live_url`), visible to enrolled students in **Student Portal → My courses** (`/student?view=courses`) while a session is upcoming or live.
- **Recordings (`replay_url`) & Resources:** Admins or assigned faculty add HTTPS recording links, Day 1–5 resources, and Day 1–5 assignment links.
- **Lecture slides (`slides_url`):** Uploaded/linked by faculty or admin per day, but **stay locked until that day's class ends** (either the scheduled `ends_at` IST timestamp passes or the assigned faculty marks the day complete in `faculty_progress`).
- **Provider access control:** Video and document hosts should restrict links to enrolled student emails on the provider itself; hiding a link in the portal before class end does not secure a publicly shareable URL.

## 4. Session Assessments (Day 1–5 Proctored Tests)

Each class day (Day 1–5) can have an optional auto-graded multiple-choice test configured in **Admin → Courses / Classes → Class resources and assignments → Day tests**:

- **Availability:** A Day `N` test unlocks in the Student Portal at `/student/assessment?course=<application_id>&day=<N>` **only after Day `N` is completed** (`sessionState === "completed"`).
- **Format & limits:** 1–30 multiple-choice questions (`A`–`F`), configurable pass mark (`0–100%`, default `50%`), and configurable duration (`1–180` minutes, default `30` minutes). One attempt per student per day (admins can reset an attempt if needed).
- **Proctoring (`app/student/assessment/proctored-test.tsx`):**
  - Requires browser camera permission (`getUserMedia`) and full-screen mode before starting.
  - Disables copy/cut/paste/context-menu/selection and common DevTools/print shortcuts.
  - Monitors full-screen exit, tab switching (`visibilitychange`), window blur, camera stream termination, second-tab opens (`BroadcastChannel`), and face checks (where browser `FaceDetector` is available).
  - Reaches `MAX_VIOLATIONS = 3` -> automatically finalizes and records status `terminated`. Expired timers (with 45s server grace) finalize automatically from the latest autosave.
- **Grading:** Automatically computes `correct / total` and `score_percent` upon submission and displays per-question review in **Your performance**.

## 5. Final Assessment on CodeChef

- Configured in **Day 6 (`Final assessment · CodeChef`)** under **Class resources and assignments**.
- The final assessment URL is validated on save (`lib/admin-controls.ts`) to require an HTTPS URL on `codechef.com` or `*.codechef.com`.
- In **Student Portal → My courses**, the **Open final assessment** link unlocks only after **all five class days** are completed (`progress.finished === 5`).

## 6. Attendance, Results, and Verifiable Certificates

- **Recording progress:** Administrators and `academic` staff (`/staff`) record Day 1–5 attendance checkboxes, overall score (`0–100`), and final result (`pending`, `passed`, or `not_passed`) for enrolled students (`review_state = 'accepted'`, `class_access = 1`, and for `c-by-horesh-sir` either verified payment or `waived`).
- **Student progress stars:** In the Student Portal, students earn one star per recorded class attendance day plus one star once a final assessment result (`passed` or `not_passed`) is recorded.
- **Issuing certificates:** Once a student's result is marked `passed`, an administrator can issue a certificate. Each certificate receives a unique sequential number from `lib/ids.ts`:
  - Legacy / manual batch format: `SCS-<COURSE>-<YYMM>-B<N>-<SERIAL>` (e.g., `SCS-CP-2611-B1-0001`)
  - Generated batch format: `SCS-<COURSE>-<YYMM>-<NN>-<SERIAL>` (e.g., `SCS-CP-2612-01-0001`)
- **Online verification (`/certificate`):** Anyone can verify a certificate ID at `/certificate?id=<CERTIFICATE_ID>` to view the issued recipient name, course title, issue date, and **Course ID / Batch ID** breakdown.

## Related Documentation

- [LAUNCH.md](../LAUNCH.md) — Environment bindings, portal setup, and Razorpay launch guide
- [docs/production-checklist.md](production-checklist.md) — Page-by-page and role-by-role launch checklist
- [docs/workflow-matrix.md](workflow-matrix.md) — End-to-end workflow matrix
- [docs/owner-runbook.md](owner-runbook.md) — Owner daily operations, batch launch, refunds, and exception handling
