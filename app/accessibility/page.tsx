import "@/app/public-restyle.css";
import { Frame } from "@/app/ui";
import { getSiteContent } from "@/lib/admin-controls";
import { INSTITUTE, SITE_NAME } from "@/lib/programme";
import { publicPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata({
  title: "Accessibility statement",
  description:
    "How Short Course Studio supports keyboard navigation, screen readers, contrast, reduced motion, and assessment accommodations.",
  path: "/accessibility",
});

export default async function AccessibilityPage() {
  const { contact } = await getSiteContent();

  return (
    <Frame>
      <section className="wrap narrow prose info-page">
        <span className="eyebrow"><i /> ACCESSIBILITY</span>
        <h1>Accessibility statement</h1>
        <p>
          {SITE_NAME} ({INSTITUTE}) aims to make course discovery, applications, portals, daily
          assessments, and certificate verification accessible to every learner, instructor, and
          staff member.
        </p>

        <section className="panel formpanel" aria-labelledby="a11y-standard-heading">
          <h2 id="a11y-standard-heading">Conformance target</h2>
          <p>
            We design and test {SITE_NAME} against the{" "}
            <strong>Web Content Accessibility Guidelines (WCAG) 2.1 Level AA</strong>. Pages are
            verified across desktop (1280px) and mobile (390px) viewports in both light and dark
            themes.
          </p>
        </section>

        <section className="panel formpanel" aria-labelledby="a11y-features-heading">
          <h2 id="a11y-features-heading">Built-in accessibility measures</h2>
          <ul>
            <li>
              <strong>Keyboard navigation:</strong> All navigation links, forms, disclosures, and
              portal actions operate with keyboard alone, with a Skip to content link and clear{" "}
              <code>:focus-visible</code> outlines.
            </li>
            <li>
              <strong>Semantic structure &amp; labels:</strong> Landmarks (<code>header</code>,{" "}
              <code>nav</code>, <code>main</code>, <code>footer</code>), single <code>h1</code>{" "}
              page titles, associated form labels, accessible button names, and live status regions
              support assistive technologies.
            </li>
            <li>
              <strong>Contrast &amp; themes:</strong> Both light and dark themes use high-contrast colour
              tokens checked for WCAG AA readability, including tabular monospace IDs for references
              and certificates.
            </li>
            <li>
              <strong>Touch targets &amp; zoom:</strong> Interactive buttons and inputs maintain a
              minimum 44px tap target and reflow cleanly at 200% browser zoom without horizontal
              page overflow.
            </li>
            <li>
              <strong>Reduced motion:</strong> Animations and transitions disable automatically
              when <code>prefers-reduced-motion: reduce</code> is active in your operating system
              or browser.
            </li>
          </ul>
        </section>

        <section className="panel formpanel" aria-labelledby="a11y-accommodations-heading">
          <h2 id="a11y-accommodations-heading">Assessment accommodations</h2>
          <p>
            If you require extra assessment time, an alternative to camera-based proctoring, or
            accessible course materials due to a disability or connectivity constraint, contact the
            organiser before your batch starts or raise a request through{" "}
            <a className="textlink" href="/student?view=support">Student Support</a>. Proctoring
            flags are reviewed by human staff rather than automatically failing a learner.
          </p>
        </section>

        <section className="panel formpanel" aria-labelledby="a11y-limitations-heading">
          <h2 id="a11y-limitations-heading">Known limitations &amp; third-party services</h2>
          <p>
            Some stages of a course use external services outside our direct control, including
            Razorpay checkout for online payments, external live video-conferencing rooms, PDF
            brochures, and CodeChef for final coding assessments. If you encounter an accessibility
            barrier in any external step, contact us so our operations team can arrange assistance.
          </p>
        </section>

        <section className="panel formpanel" aria-labelledby="a11y-feedback-heading">
          <h2 id="a11y-feedback-heading">Report an accessibility barrier</h2>
          <p>
            If any page, form, or document is difficult to use with your assistive technology,
            please share the page URL and a short description of the issue.
          </p>
          <p>
            {contact ? (
              <>
                Email the organiser at{" "}
                <a className="textlink" href={"mailto:" + contact}>{contact}</a>, or use the{" "}
                <a className="textlink" href="/contact">Contact us</a> page.
              </>
            ) : (
              <>
                Reach the team via <a className="textlink" href="/contact">Contact us</a> or{" "}
                <a className="textlink" href="/help">Help &amp; support</a>.
              </>
            )}
          </p>
        </section>

        <div className="portal-links">
          <a className="btn secondary" href="/help">Help &amp; support</a>
          <a className="btn secondary" href="/contact">Contact us</a>
          <a className="btn secondary" href="/privacy">Privacy notice</a>
        </div>
      </section>
    </Frame>
  );
}
