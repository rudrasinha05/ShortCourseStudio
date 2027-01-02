# Faculty → Instructor wording: what is left on purpose

The visible word "Faculty" was replaced with "Instructor" everywhere except the items below.
Check again after the live/develop reconcile (see docs/LIVE_STATE.md).

## 1. app/faculty/** (not edited, live has code there that develop lacks)
Visible strings that still say "Faculty" (file:line | text):

- app/faculty/agreement/page.tsx:8 | "Faculty agreement"
- app/faculty/agreement/page.tsx:15 | "Faculty agreement"
- app/faculty/agreement/page.tsx:49 | Keep your bank account and PAN up to date in your Faculty income workspace.
- app/faculty/auth/[...action]/route.ts:25 | "Submit this form from the Faculty Portal."
- app/faculty/auth/[...action]/route.ts:25 | "Faculty account action not found."
- app/faculty/course-submission.tsx:8 | Faculty Course Submission Form
- app/faculty/course-submission.tsx:17 | Completed Faculty Course Submission Form
- app/faculty/course-submission.tsx:28 | Faculty name
- app/faculty/course-submission.tsx:60 | 06 Faculty supporting credentials
- app/faculty/expert/page.tsx:61 | Back to Faculty Portal
- app/faculty/faculty-missing-shell.tsx:16 | "Type your name exactly as it appears on your faculty profile."
- app/faculty/faculty-missing-shell.tsx:31 | ← Back to Faculty
- app/faculty/faculty-missing-shell.tsx:33 | "Faculty tools"
- app/faculty/faculty-missing-shell.tsx:36 | Faculty workspace
- app/faculty/guidelines.tsx:4 | "Faculty guidelines"
- app/faculty/guidelines.tsx:12 | Faculty enrolling as participants
- app/faculty/guidelines.tsx:25 | Faculty teaching or mentoring a batch
- app/faculty/invite/page.tsx:45 | Accepting assigns the batch to your Faculty workspace so you can upload slides, schedule live links, and author daily proctored tests.
- app/faculty/loading.tsx:4 | "Loading Faculty Portal"
- app/faculty/login/page.tsx:11 | "Faculty Sign in and Sign up"
- app/faculty/login/page.tsx:23 | "Sign in to the faculty account that requested this link, then open the link again."
- app/faculty/login/page.tsx:27 | "Faculty workspace"
- app/faculty/login/page.tsx:36 | "Faculty access"
- app/faculty/login/page.tsx:37 | "Create faculty account"
- app/faculty/login/page.tsx:37 | "Faculty sign in"
- app/faculty/login/page.tsx:38 | "Confirm the email on your faculty account."
- app/faculty/login/page.tsx:38 | "Access your teaching workspace with your faculty account."
- app/faculty/login/page.tsx:41 | Your faculty email is already verified.
- app/faculty/login/page.tsx:42 | Open Faculty Portal
- app/faculty/login/page.tsx:46 | "This verification link is invalid or incomplete. Request a new verification link from the Faculty Portal."
- app/faculty/login/page.tsx:46 | "Sign in with your faculty account first, then open your verification link again."
- app/faculty/login/page.tsx:47 | "Return to Faculty Portal"
- app/faculty/login/page.tsx:49 | "Faculty account options"
- app/faculty/login/page.tsx:77 | "Verify your email and complete your faculty profile to access the teaching workspace."
- app/faculty/login/page.tsx:77 | "Use your registered faculty account. If you don’t have one yet, choose Create account."
- app/faculty/page.tsx:30 | "Faculty Portal"
- app/faculty/page.tsx:38 | "Faculty guidelines"
- app/faculty/page.tsx:39 | "Review your faculty details and sign-in account."
- app/faculty/page.tsx:58 | Faculty Portal
- app/faculty/page.tsx:59 | "Faculty access guide"
- app/faculty/page.tsx:66 | Faculty workspace
- app/faculty/page.tsx:66 | "Verify your faculty email"
- app/faculty/page.tsx:66 | "Faculty access is disabled"
- app/faculty/page.tsx:66 | "Complete your faculty profile"
- app/faculty/page.tsx:66 | "Sign in with a faculty account"
- app/faculty/page.tsx:66 | "Your faculty profile is currently inactive. Ask an administrator to re-enable your faculty access."
- app/faculty/page.tsx:66 | "Create a faculty account or sign in with your existing faculty credentials."
- app/faculty/page.tsx:68 | Verification link sent. Open it while signed in to this faculty account.
- app/faculty/page.tsx:69 | Verification emails are not set up on this site, so the course organiser verifies faculty accounts. Share your username
- app/faculty/page.tsx:72 | If it’s different from your registered faculty email, sign out and sign back in with the correct account.
- app/faculty/page.tsx:73 | An administrator can restore access to an inactive faculty profile.
- app/faculty/page.tsx:74 | Complete your faculty profile
- app/faculty/page.tsx:75 | Open faculty sign-in
- app/faculty/page.tsx:93 | "Email verified. Your Faculty Portal access is active."
- app/faculty/page.tsx:96 | Faculty Portal
- app/faculty/page.tsx:99 | "Faculty sections"
- app/faculty/page.tsx:109 | "My faculty bio"
- app/faculty/page.tsx:217 | Faculty income
- app/faculty/payout-bank-panel.tsx:26 | Use a bank account in your name for manual faculty payouts. Details are encrypted and only the Admin Owner can open the full record. Saving details doe
- app/faculty/payout-statement/page.tsx:31 | Faculty payouts

Also shown from this folder until it is done: the PDF file name `Faculty_Course_Submission_Form_Blank.pdf` (app/faculty/course-submission-form/route.ts) and the form title in app/faculty/course-submission.tsx.
Pages built with `PortalFrame` (app/portal-ui.tsx) and the header button in app/ui.tsx already show "Instructor" for the Faculty portal, because the label is mapped there and the key `"Faculty"` is kept.

## 2. Stored values and keys (changing them would break data, audit history or signed text)
- `designation` default "Faculty" written for admin-entered courses: app/admin/add-course/submit/route.ts:27
- Audit action names (stored in admin_audit): "verify faculty account", "remove unverified faculty account", "faculty edited own profile", "edit faculty profile", "edit faculty profile and sign-in email", "upload faculty photo", "remove faculty photo", "view faculty payout bank details", "issue faculty payout statement", "approve faculty payout statement", "assign faculty", "sign faculty agreement", and the data-reset audit detail "kept faculty:" (lib/data-reset.ts).
- Signed agreement text `agreementText()` "Short Course Studio faculty agreement …" (lib/faculty-missing.ts:54): it is the text a person signs; changing it needs a new agreement version.
- Student profile answer "College / faculty" in HEARD_FROM (lib/profile-rules.ts:41): stored answer; also a different meaning (college faculty/department), so not an instructor label.
- Roles, portal keys, enum strings, cookie/session keys, form field names, query keys, table/column names, class names, ids, env names (FACULTY_EMAIL_FROM), route paths.
- `PortalRole` key "Faculty" (app/ui.tsx) and `roleName.faculty` key in app/academic-desk.tsx: the key stays, only the display label changes.

## 3. Third-party provider templates
No provider template body (WhatsApp / Fast2SMS / OneSignal / Razorpay notes) contains the word "faculty", so none was touched.
