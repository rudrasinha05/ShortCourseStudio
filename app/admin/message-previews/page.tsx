import "@/app/public-restyle.css";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Frame } from "@/app/ui";
import { Chip } from "@/components/ui/kaksha";
import { getNoticeTemplates } from "@/lib/admin-controls";
import { readBatchStart } from "@/lib/batch-schedule";
import { reminderChannels } from "@/lib/class-reminders";
import { getClassSessions } from "@/lib/class-sessions";
import { otpChannels } from "@/lib/contact-otp";
import { cfg, getCourses, isPortalAdmin } from "@/lib/enrollment";
import {
  buildClassReminderPreviews,
  buildLifecyclePreviews,
  buildOtpPreviews,
} from "@/lib/message-previews";
import { publicCourseTitle } from "@/lib/programme";
import { getSiteBaseUrl, NOINDEX_ROBOTS } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Message template previews",
  description: "Administrator preview of code-backed Email, WhatsApp, OTP, and student notice templates.",
  robots: NOINDEX_ROBOTS,
  referrer: "same-origin" as const,
};

export default async function AdminMessagePreviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; day?: string; role?: string }>;
}) {
  const h = await headers();
  if (!isPortalAdmin(h)) redirect("/admin/login");

  const [params, allCourses, notices, baseUrl] = await Promise.all([
    searchParams,
    getCourses(),
    getNoticeTemplates(),
    getSiteBaseUrl(),
  ]);

  const published = allCourses.filter((c) => c.visibility !== "deleted");
  const selectedCourse =
    published.find((c) => c.slug === params.course) ??
    published.find((c) => readBatchStart(c.schedule)) ??
    published[0];

  const dayNum = Math.min(5, Math.max(1, Number.parseInt(params.day ?? "1", 10) || 1));
  const role: "student" | "faculty" = params.role === "faculty" ? "faculty" : "student";

  const sessions = selectedCourse ? await getClassSessions(selectedCourse.slug, selectedCourse.batch) : [];
  const daySlot = sessions.find((s) => s.day === dayNum);
  const startsAt =
    daySlot?.starts_at ||
    (selectedCourse?.schedule ? readBatchStart(selectedCourse.schedule) : "") ||
    "";

  const origin = baseUrl?.origin ?? "https://short-course-studio-rs.rudrasinha05.chatgpt.site";
  const courseTitle = selectedCourse ? publicCourseTitle(selectedCourse) : "Short Course";
  const channels = reminderChannels();
  const otp = otpChannels();

  const reminder = buildClassReminderPreviews({
    title: courseTitle,
    batch: selectedCourse?.batch ?? "batch-1",
    day: dayNum,
    startsAt,
    mode: selectedCourse?.mode ?? "Online",
    role,
    siteOrigin: origin,
    // Non-secret template identifiers only (never read API keys or access tokens here).
    whatsappTemplateName: cfg.WHATSAPP_TEMPLATE_NAME,
    whatsappTemplateLanguage: cfg.WHATSAPP_TEMPLATE_LANGUAGE,
  });

  const otpPreview = buildOtpPreviews();
  const lifecyclePreview = buildLifecyclePreviews(courseTitle, selectedCourse?.schedule ?? "");

  return (
    <Frame portalHeader={{ role: "Admin", path: "/admin/message-previews", signedIn: true }}>
      <div className="wrap portal">
        <a className="textlink" href="/admin?section=website&view=messages">
          ← Back to Admin Website &amp; Messages
        </a>

        <section className="panel formpanel" aria-labelledby="previews-heading">
          <span className="eyebrow"><i /> ADMIN DIAGNOSTIC · READ-ONLY</span>
          <h1 id="previews-heading">Email &amp; WhatsApp template previews</h1>
          <p>
            Honest read-only preview of every outbound message format currently implemented in
            Short Course Studio code. No messages are sent from this page, and provider secrets are
            never displayed.
          </p>

          <div className="k-preview-chips" aria-label="Channel readiness">
            <Chip tone={channels.email ? "ok" : "warn"}>
              Resend class email: {channels.email ? "Configured" : "Not configured"}
            </Chip>
            <Chip tone={channels.whatsapp ? "ok" : "warn"}>
              WhatsApp Cloud template: {channels.whatsapp ? "Configured" : "Not configured"}
            </Chip>
            <Chip tone={otp.email ? "ok" : "warn"}>
              OTP email: {otp.email ? "Configured" : "Not configured"}
            </Chip>
            <Chip tone={otp.phone ? "ok" : "warn"}>
              OTP SMS (Twilio): {otp.phone ? "Configured" : "Not configured"}
            </Chip>
          </div>

          <form className="portal-fields" method="get" action="/admin/message-previews" aria-label="Preview parameters">
            <label htmlFor="preview-course">
              Course &amp; batch
              <select id="preview-course" name="course" defaultValue={selectedCourse?.slug ?? ""}>
                {published.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {publicCourseTitle(c)} ({c.batch})
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="preview-day">
              Class day
              <select id="preview-day" name="day" defaultValue={String(dayNum)}>
                {[1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={String(d)}>
                    Day {d}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="preview-role">
              Recipient role
              <select id="preview-role" name="role" defaultValue={role}>
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
              </select>
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn primary" type="submit">
                Update preview
              </button>
            </div>
          </form>
        </section>

        <div className="k-preview-grid" style={{ marginTop: 18 }}>
          <section className="panel formpanel" aria-labelledby="email-reminder-heading">
            <span className="eyebrow">lib/class-reminders.ts · RESEND EMAIL</span>
            <h2 id="email-reminder-heading">24-hour class reminder (Email)</h2>
            <p>
              <strong>Sender:</strong>{" "}
              <span className="mono">{cfg.REMINDER_EMAIL_FROM || "(REMINDER_EMAIL_FROM not set)"}</span>
            </p>
            <p>
              <strong>Subject:</strong> <span className="mono">{reminder.email.subject}</span>
            </p>
            <pre className="k-preview-pre">{reminder.email.body}</pre>
          </section>

          <section className="panel formpanel" aria-labelledby="wa-reminder-heading">
            <span className="eyebrow">lib/class-reminders.ts · META CLOUD API</span>
            <h2 id="wa-reminder-heading">24-hour class reminder (WhatsApp)</h2>
            <p>
              <strong>Template:</strong>{" "}
              <span className="mono">{reminder.whatsapp.templateName}</span>
            </p>
            <pre className="k-preview-pre">{reminder.whatsapp.renderedSummary}</pre>
          </section>

          <section className="panel formpanel" aria-labelledby="otp-preview-heading">
            <span className="eyebrow">lib/contact-otp.ts · EMAIL &amp; TWILIO SMS</span>
            <h2 id="otp-preview-heading">Contact verification OTP</h2>
            <p>
              <strong>Email subject:</strong> <span className="mono">{otpPreview.emailSubject}</span>
            </p>
            <pre className="k-preview-pre">{otpPreview.body}</pre>
            <p>
              <small>Sample 6-digit code shown for preview only. Real codes expire after 10 minutes.</small>
            </p>
          </section>

          <section className="panel formpanel" aria-labelledby="lifecycle-preview-heading">
            <span className="eyebrow">lib/batch-operations.ts · IN-PORTAL NOTICES</span>
            <h2 id="lifecycle-preview-heading">Batch postpone &amp; cancel defaults</h2>
            <p><strong>Postpone default</strong></p>
            <pre className="k-preview-pre">{lifecyclePreview.postpone}</pre>
            <p><strong>Cancel default</strong></p>
            <pre className="k-preview-pre">{lifecyclePreview.cancel}</pre>
          </section>
        </div>

        <section className="panel formpanel" style={{ marginTop: 18 }} aria-labelledby="saved-notices-heading">
          <span className="eyebrow">lib/admin-controls.ts · SAVED SITE NOTICES</span>
          <h2 id="saved-notices-heading">Configured application &amp; class notices</h2>
          <p>
            These texts are stored in <code>admin_settings</code> (key <code>notices</code>) and
            rendered inside Student Portal and application receipts.
          </p>
          <div className="k-table-wrap tablewrap" tabIndex={0} role="region" aria-label="Configured notice templates">
            <table className="k-table">
              <caption className="sr-only">Configured student notice templates</caption>
              <thead>
                <tr>
                  <th scope="col">Slot</th>
                  <th scope="col">Current saved text</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="mono">receipt</td>
                  <td>{notices.receipt || "(Blank — no custom receipt note configured)"}</td>
                </tr>
                <tr>
                  <td className="mono">accepted</td>
                  <td>{notices.accepted || "(Blank — no custom acceptance note configured)"}</td>
                </tr>
                <tr>
                  <td className="mono">declined</td>
                  <td>{notices.declined || "(Blank — no custom decline note configured)"}</td>
                </tr>
                <tr>
                  <td className="mono">classReminder</td>
                  <td>{notices.classReminder || "(Blank — no custom class reminder note configured)"}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="actions">
            <a className="btn secondary" href="/admin?section=website&view=messages#notice-templates">
              Edit saved notices in Admin
            </a>
          </div>
        </section>
      </div>
    </Frame>
  );
}
