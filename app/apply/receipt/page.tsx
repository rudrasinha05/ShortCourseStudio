import "@/app/public-restyle.css";
import { cookies, headers } from "next/headers";
import { Calendar, FileText, LogIn, ShieldCheck } from "lucide-react";
import { Frame } from "@/app/ui";
import { Chip } from "@/components/ui/kaksha";
import { KEmptyState } from "@/components/platform/empty-and-skeleton";
import { PrintButton } from "@/components/platform/print-button";
import { priceText } from "@/lib/admin-controls";
import { readBatchStart } from "@/lib/batch-schedule";
import { checkoutApplication, getBillingAddress, paymentAmount } from "@/lib/billing";
import { getClassSessions, hasClassAccess } from "@/lib/class-sessions";
import { cDayNumber } from "@/lib/courses";
import { db, getCourses } from "@/lib/enrollment";
import { flagEnabled } from "@/lib/feature-flags";
import { accessCookie, refPattern, reviewLabels } from "@/lib/form-workflows";
import { batchCode, courseIdFor } from "@/lib/ids";
import { requestIdentity } from "@/lib/portals";
import { publicCourseTitle, SITE_NAME } from "@/lib/programme";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import { portalLoginPath } from "@/app/site-auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Payment receipt",
  description: "Printable course fee receipt and payment breakdown from your Short Course Studio record.",
  robots: NOINDEX_ROBOTS,
  referrer: "same-origin" as const,
};

function receiptHeading(state: string): {
  title: string;
  badge: string;
  tone: "ok" | "warn" | "bad" | undefined;
} {
  if (state === "paid") return { title: "Payment receipt", badge: "Payment verified", tone: "ok" };
  if (state === "test_paid") {
    return { title: "Test payment receipt", badge: "Test mode — no real fee collected", tone: "warn" };
  }
  if (state === "waived") return { title: "Fee waiver receipt", badge: "Fee waived (₹0)", tone: "ok" };
  if (state === "refunded") return { title: "Refunded payment receipt", badge: "Refunded", tone: "bad" };
  return { title: "Fee summary (unpaid)", badge: "Payment pending", tone: "warn" };
}

function formatIstDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso.slice(0, 10) || "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(ms)) + " IST";
}

export default async function ApplicationReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const [params, cookieStore, reqHeaders] = await Promise.all([searchParams, cookies(), headers()]);
  const id = typeof params.ref === "string" && refPattern.test(params.ref.trim()) ? params.ref.trim() : "";
  const user = requestIdentity(reqHeaders);
  const rawCookie = cookieStore.get(accessCookie)?.value;
  const { row } = id ? await checkoutApplication(id, rawCookie, user?.id) : { row: null };

  if (!row) {
    const loginHref = portalLoginPath(id ? "/apply/receipt?ref=" + encodeURIComponent(id) : "/student?view=applications");
    return (
      <Frame>
        <section className="wrap narrow prose">
          <span className="eyebrow"><i /> PAYMENT RECEIPT</span>
          <h1>Payment receipt</h1>
          <KEmptyState
            title={id ? "Sign in or verify your tracking code to view this receipt" : "No application reference selected"}
            description="Receipts contain personal billing and payment details and are visible only to the applicant who owns the record."
            icon={<FileText size={20} />}
            actions={
              <>
                <a className="btn primary" href={loginHref}>
                  <LogIn size={16} aria-hidden="true" /> Sign in to Student Portal
                </a>
                <a
                  className="btn secondary"
                  href={id ? "/application-status?ref=" + encodeURIComponent(id) : "/application-status"}
                >
                  Recover with tracking code
                </a>
              </>
            }
          />
        </section>
      </Frame>
    );
  }

  const allCourses = await getCourses();
  const course = allCourses.find((c) => c.slug === row.slug);
  const title = course ? publicCourseTitle(course) : row.slug;
  const legacyDay = !!cDayNumber(row.slug);
  const enrolled = !legacyDay && hasClassAccess(row);

  const [billing, courseId, batchInfo, sessions, calendarEnabled] = await Promise.all([
    legacyDay ? null : getBillingAddress(row.id),
    courseIdFor(row.slug, course?.title ?? row.slug),
    batchCode(row.slug, row.batch, course?.title ?? row.slug),
    enrolled ? getClassSessions(row.slug, row.batch) : Promise.resolve([]),
    flagEnabled(db(), "calendar_ics"),
  ]);

  const hasCalendar =
    calendarEnabled &&
    (sessions.some((s) => s.starts_at && s.ends_at) ||
      !!(course?.schedule && readBatchStart(course.schedule)));

  const feePaise = paymentAmount(row);
  const isWaived = row.payment_state === "waived";
  const isSettled = row.payment_state === "paid" || row.payment_state === "test_paid";
  const isRefunded = row.payment_state === "refunded";
  const netPaidPaise = isWaived ? 0 : isSettled ? feePaise : 0;
  const heading = receiptHeading(row.payment_state);

  return (
    <Frame>
      <section className="wrap narrow prose">
        <span className="eyebrow no-print"><i /> ENROLLMENT RECORD</span>
        <h1 className="no-print">{heading.title}</h1>

        <article className="k-receipt-sheet" aria-label="Course fee receipt">
          <header className="k-receipt-head">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="k-receipt-logo" src="/scs-logo.png" alt={SITE_NAME} width="58" height="52" />
              <span className="eyebrow">{SITE_NAME}</span>
              <h2>{heading.title}</h2>
            </div>
            <Chip tone={heading.tone}>
              <ShieldCheck size={14} aria-hidden="true" /> {heading.badge}
            </Chip>
          </header>

          <dl className="k-receipt-meta">
            <div>
              <dt>Application reference</dt>
              <dd className="mono">{row.id}</dd>
            </div>
            <div>
              <dt>Recorded on</dt>
              <dd>{formatIstDate(row.created_at)}</dd>
            </div>
            <div>
              <dt>Course</dt>
              <dd>{title}</dd>
            </div>
            <div>
              <dt>Course &amp; Batch ID</dt>
              <dd className="mono">{courseId} · {batchInfo.code}</dd>
            </div>
            <div>
              <dt>Review status</dt>
              <dd>{reviewLabels[row.review_state] ?? row.review_state}</dd>
            </div>
            <div>
              <dt>Class access</dt>
              <dd>{enrolled ? "Granted" : "Not granted yet"}</dd>
            </div>
            {row.payment_id && (
              <div>
                <dt>Gateway payment ID</dt>
                <dd className="mono">{row.payment_id}</dd>
              </div>
            )}
            {row.order_id && (
              <div>
                <dt>Checkout order ID</dt>
                <dd className="mono">
                  {row.order_id}
                  {row.payment_order_mode ? ` (${row.payment_order_mode} mode)` : ""}
                </dd>
              </div>
            )}
          </dl>

          <dl className="k-receipt-meta" aria-label="Participant and billing details">
            <div>
              <dt>Participant</dt>
              <dd>
                <strong>{row.name}</strong>
                <br />
                {row.email}
                <br />
                {row.college}
              </dd>
            </div>
            <div>
              <dt>Billing address</dt>
              <dd>
                {billing ? (
                  <>
                    <strong>{billing.name}</strong>
                    <br />
                    {billing.addressLine}
                    {billing.addressExtra ? `, ${billing.addressExtra}` : ""}
                    <br />
                    {billing.city}, {billing.state} — {billing.pin}
                  </>
                ) : isWaived ? (
                  "Not required for a ₹0 fee-waived application."
                ) : (
                  "No billing address saved on this application yet."
                )}
              </dd>
            </div>
          </dl>

          <div className="k-table-wrap tablewrap" tabIndex={0} role="region" aria-label="Fee breakdown">
            <table className="k-table">
              <caption className="sr-only">Fee breakdown for application {row.id}</caption>
              <thead>
                <tr>
                  <th scope="col">Line item</th>
                  <th scope="col">Details</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Course fee</td>
                  <td>{title} ({batchInfo.code})</td>
                  <td className="mono">{priceText(feePaise)}</td>
                </tr>
                {isWaived && (
                  <tr>
                    <td>Institutional fee waiver</td>
                    <td>Verified eligibility</td>
                    <td className="mono">-{priceText(feePaise)}</td>
                  </tr>
                )}
                {isRefunded && (
                  <tr>
                    <td>Refund status</td>
                    <td>Fee refunded to the original payment method</td>
                    <td className="mono">-{priceText(feePaise)}</td>
                  </tr>
                )}
                <tr className="k-receipt-total">
                  <td>
                    {isWaived
                      ? "Total payable"
                      : isSettled
                        ? "Total paid"
                        : isRefunded
                          ? "Net retained"
                          : "Amount due"}
                  </td>
                  <td>
                    {row.payment_state === "test_paid"
                      ? "Test mode transaction — no real money charged"
                      : isWaived
                        ? "Waived — ₹0 collected"
                        : isSettled
                          ? "Verified online payment"
                          : isRefunded
                            ? "Enrollment ended upon refund"
                            : "Not paid yet"}
                  </td>
                  <td className="mono">
                    {row.payment_state === "unpaid" ? priceText(feePaise) : priceText(netPaidPaise)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="k-receipt-note">
            This document is a course-fee payment receipt generated directly from Short Course Studio
            enrollment records. It is <strong>not a GST tax invoice</strong>. Keep your application
            reference for support enquiries, and never share your private tracking code.
          </p>
        </article>

        <div className="actions no-print" style={{ marginTop: 18 }}>
          <PrintButton label="Print receipt" variant="primary" />
          {enrolled && hasCalendar && (
            <a className="btn primary" href={"/api/calendar/" + encodeURIComponent(row.slug)} download>
              <Calendar size={16} aria-hidden="true" /> Add to calendar
            </a>
          )}
          <a className="btn secondary" href={"/apply?ref=" + encodeURIComponent(row.id)}>
            Back to application
          </a>
          <a className="btn secondary" href="/student?view=applications">
            Student Portal
          </a>
        </div>
      </section>
    </Frame>
  );
}
