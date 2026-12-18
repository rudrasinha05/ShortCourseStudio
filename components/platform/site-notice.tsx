"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "scs-cookie-notice-ack";
const EVENT_NAME = "scs-cookie-notice-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT_NAME, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT_NAME, callback);
  };
}

function getClientVisible(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

function getServerVisible(): boolean {
  return true;
}

// Honest essential-only notice (file names avoid words that privacy filters block, so the page never depends on them).
// Only mounted when the `cookie_notice` feature flag is explicitly enabled by an administrator.
export function SiteNotice() {
  const visible = useSyncExternalStore(subscribe, getClientVisible, getServerVisible);

  if (!visible) return null;

  const acknowledge = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage access failures.
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  };

  return (
    <aside
      className="k-notice-banner no-print"
      aria-label="Essential cookies notice"
      role="region"
    >
      <div className="k-notice-copy">
        <strong>Essential cookies only</strong>
        <p>
          Short Course Studio uses strictly necessary cookies for portal sign-in, security, and
          application recovery, plus local browser storage for your light/dark theme preference. We
          do not use advertising or cross-site tracking cookies.
        </p>
      </div>
      <div className="k-notice-actions">
        <a className="btn secondary" href="/privacy">
          Privacy notice
        </a>
        <button type="button" className="btn primary" onClick={acknowledge}>
          Understood
        </button>
      </div>
    </aside>
  );
}
