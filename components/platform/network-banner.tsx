"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Wifi, WifiOff, X } from "lucide-react";

type NetState = "normal" | "offline" | "slow" | "online";

type ConnectionLike = {
  effectiveType?: string;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};

function readConnection(): ConnectionLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: ConnectionLike }).connection;
}

function isSlowConnection(): boolean {
  const conn = readConnection();
  if (!conn) return false;
  return conn.effectiveType === "slow-2g" || conn.effectiveType === "2g" || conn.saveData === true;
}

// Progressive offline / slow-network banner.
// Renders null during SSR and normal online browsing so visible text on all existing routes stays unchanged.
export function NetworkBanner() {
  const [state, setState] = useState<NetState>("normal");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let wasOffline = false;
    let onlineTimer: ReturnType<typeof setTimeout> | undefined;

    const evaluate = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        wasOffline = true;
        setDismissed(false);
        setState("offline");
        return;
      }
      if (wasOffline) {
        wasOffline = false;
        setDismissed(false);
        setState("online");
        if (onlineTimer) clearTimeout(onlineTimer);
        onlineTimer = setTimeout(() => {
          setState(isSlowConnection() ? "slow" : "normal");
        }, 5000);
        return;
      }
      if (isSlowConnection()) {
        setState("slow");
      } else {
        setState("normal");
      }
    };

    evaluate();

    const onOffline = () => {
      wasOffline = true;
      setDismissed(false);
      setState("offline");
    };
    const onOnline = () => evaluate();
    const conn = readConnection();

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    conn?.addEventListener?.("change", evaluate);

    return () => {
      if (onlineTimer) clearTimeout(onlineTimer);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      conn?.removeEventListener?.("change", evaluate);
    };
  }, []);

  if (state === "normal" || dismissed) return null;

  const isOffline = state === "offline";
  const isSlow = state === "slow";

  return (
    <div
      className="k-net-banner no-print"
      data-state={state}
      role={isOffline ? "alert" : "status"}
      aria-live={isOffline ? "assertive" : "polite"}
    >
      <div className="wrap k-net-inner">
        <div className="k-net-copy">
          {isOffline ? <WifiOff size={18} aria-hidden="true" /> : <Wifi size={18} aria-hidden="true" />}
          <span>
            {isOffline
              ? "You appear to be offline. Your saved records are safe — reconnect before submitting forms or starting payment."
              : isSlow
                ? "Slow network detected. Pages and forms may take a few extra seconds to respond."
                : "Connection restored. You are back online."}
          </span>
        </div>
        <div className="k-net-actions">
          {isOffline && (
            <button
              type="button"
              className="k-net-btn"
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          )}
          <button
            type="button"
            className="k-net-btn"
            aria-label="Dismiss network notice"
            onClick={() => setDismissed(true)}
          >
            <X size={15} aria-hidden="true" /> Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
