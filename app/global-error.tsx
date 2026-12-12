"use client";

import "./globals.css";
import "./platform-additions.css";
import { AlertTriangle, Home, LifeBuoy, RefreshCw } from "lucide-react";
import { SITE_NAME } from "@/lib/programme";

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en-IN">
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <header className="top">
          <div className="wrap nav">
            <a className="brand" href="/">
              <span className="logo" aria-hidden="true">SCS</span>
              <span>
                <strong>{SITE_NAME}<i className="wordmark-dot" aria-hidden="true" /></strong>
                <small>From classroom to career-ready skills</small>
              </span>
            </a>
            <nav aria-label="Main">
              <a href="/">Home</a>
              <a href="/courses">Courses</a>
              <a href="/help">Help</a>
            </nav>
          </div>
        </header>
        <main id="main">
          <section className="wrap narrow prose">
            <div className="panel formpanel" role="alert">
              <span className="mini" aria-hidden="true"><AlertTriangle size={21} /></span>
              <span className="eyebrow"><i /> 500 · SERVICE INTERRUPTION</span>
              <h1>Something went wrong</h1>
              <p>
                An unexpected error interrupted this page. Your applications, enrollments, and
                payment records remain safe. Please retry or return to the home page.
              </p>
              {error?.digest && (
                <p>
                  <span className="k-code-chip">Reference: {error.digest}</span>
                </p>
              )}
              <div className="actions">
                <button type="button" className="btn primary" onClick={() => reset()}>
                  <RefreshCw size={16} aria-hidden="true" /> Try again
                </button>
                <a className="btn secondary" href="/">
                  <Home size={16} aria-hidden="true" /> Back to home
                </a>
                <a className="btn secondary" href="/help">
                  <LifeBuoy size={16} aria-hidden="true" /> Help &amp; support
                </a>
              </div>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
