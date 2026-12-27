"use client";

import {useEffect, useState} from "react";
import {Bell, BellOff, ShieldCheck} from "lucide-react";

const SITE_ORIGIN = "https://www.shortcoursestudio.in";
const SDK_URL = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";

type SDK = {
  init(options: {
    appId: string;
    safari_web_id: string;
    notifyButton: {enable: boolean};
    welcomeNotification: {disable: boolean};
    promptOptions: {slidedown: {prompts: {type: "push"; autoPrompt: boolean}[]}};
  }): Promise<void>;
  Notifications: {isPushSupported(): boolean; permission: boolean; addEventListener(event: "permissionChange", callback: () => void): void; removeEventListener(event: "permissionChange", callback: () => void): void};
  User: {PushSubscription: {optedIn: boolean; id: string | null; optIn(): Promise<void>; optOut(): Promise<void>; addEventListener(event: "change", callback: () => void): void; removeEventListener(event: "change", callback: () => void): void}};
};
type DeferredWindow = Window & {OneSignalDeferred?: Array<(sdk: SDK) => void | Promise<void>>};
let sdkPromise: Promise<SDK> | undefined;

function loadSDK(): Promise<SDK> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<SDK>((resolve, reject) => {
    const target = window as DeferredWindow;
    target.OneSignalDeferred = target.OneSignalDeferred || [];
    const timer = window.setTimeout(() => reject(new Error("SDK load timeout")), 20000);
    target.OneSignalDeferred.push(async sdk => {
      try {
        await sdk.init({
          appId: "254d57b7-0ffc-4ada-b719-76db6ae4cc10",
          safari_web_id: "web.onesignal.auto.185a3882-a3fa-4e4c-9216-d752294e35fc",
          notifyButton: {enable: false},
          welcomeNotification: {disable: true},
          promptOptions: {slidedown: {prompts: [{type: "push", autoPrompt: false}]}},
        });
        resolve(sdk);
      } catch (error) {
        reject(error);
      } finally {
        window.clearTimeout(timer);
      }
    });
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("SDK script unavailable"));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

type State = "idle" | "loading" | "enabled" | "disabled" | "blocked" | "unsupported" | "origin" | "error";

function subscriptionState(instance: SDK): State {
  if (!instance.Notifications.isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return instance.User.PushSubscription.optedIn && instance.User.PushSubscription.id && instance.Notifications.permission ? "enabled" : "disabled";
}

export function WebPushPreferences() {
  const [sdk, setSDK] = useState<SDK | null>(null);
  const [state, setState] = useState<State>("idle");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sdk) return;
    const update = () => setState(subscriptionState(sdk));
    sdk.User.PushSubscription.addEventListener("change", update);
    sdk.Notifications.addEventListener("permissionChange", update);
    return () => {
      sdk.User.PushSubscription.removeEventListener("change", update);
      sdk.Notifications.removeEventListener("permissionChange", update);
    };
  }, [sdk]);

  async function initialize() {
    if (window.location.origin !== SITE_ORIGIN) {setState("origin"); return;}
    if (!window.isSecureContext || !("serviceWorker" in navigator) || !("Notification" in window)) {
      setState("unsupported"); return;
    }
    setState("loading");
    try {
      const instance = await loadSDK();
      setSDK(instance);
      setState(subscriptionState(instance));
    } catch {
      setState("error");
    }
  }

  async function changeSubscription(enable: boolean) {
    if (!sdk || busy) return;
    setBusy(true);
    try {
      if (enable) await sdk.User.PushSubscription.optIn();
      else await sdk.User.PushSubscription.optOut();
      setState(subscriptionState(sdk));
    } catch {
      if (Notification.permission === "denied") setState("blocked");
      else setState("error");
    } finally {
      setBusy(false);
    }
  }

  const status: Record<State, string> = {
    idle: "Not checked on this browser",
    loading: "Connecting to OneSignal…",
    enabled: "Browser notifications are enabled",
    disabled: "Browser notifications are off",
    blocked: "Notifications are blocked in your browser settings",
    unsupported: "Push notifications are not supported in this browser",
    origin: "Open the main SCS website to manage notifications",
    error: "Could not connect or update your subscription. Reload to try again.",
  };

  return <section className="panel formpanel s3-card" aria-labelledby="push-heading">
    <div className="s3-page-head"><div>
      <span className="k-pill muted">Optional · This browser</span>
      <h2 id="push-heading"><Bell size={22} aria-hidden="true"/> Browser push notifications</h2>
      <p>Receive general Short Course Studio announcements and course updates even when you are not on this page.</p>
    </div></div>
    <p role="status" aria-live="polite"><strong>{status[state]}</strong></p>
    {state === "idle" && <button type="button" className="btn primary" onClick={initialize}>Set up or manage browser notifications</button>}
    {state === "disabled" && <button type="button" className="btn primary" disabled={busy} onClick={() => changeSubscription(true)}><Bell size={17} aria-hidden="true"/> {busy ? "Please wait…" : "Enable notifications"}</button>}
    {state === "enabled" && <button type="button" className="btn secondary" disabled={busy} onClick={() => changeSubscription(false)}><BellOff size={17} aria-hidden="true"/> {busy ? "Please wait…" : "Turn off notifications"}</button>}
    {state === "blocked" && <p>In your browser site settings, allow notifications for this website, then reload this page and try again.</p>}
    {state === "unsupported" && <p>Try a supported desktop browser. On compatible iPhones and iPads, add the website to the Home Screen and open it there first.</p>}
    {state === "origin" && <a className="btn primary" href={SITE_ORIGIN + "/notifications/preferences"}>Open notification preferences on SCS</a>}
    {state === "error" && <button type="button" className="btn secondary" onClick={() => window.location.reload()}>Reload page</button>}
    <div className="mutedbox" style={{marginTop:20}}>
      <p><ShieldCheck size={18} aria-hidden="true"/> <strong>Your choice, your device.</strong></p>
      <p>OneSignal processes your browser and push subscription information when you choose to connect. Browser push notifications are optional and are not linked to your SCS account in this setup. Do not use them for private application, payment or student information. You can turn them off here or in your browser settings. Your existing portal notifications will continue working.</p>
      <p><a className="textlink" href="/privacy">SCS privacy notice</a> · <a className="textlink" href="https://onesignal.com/privacy_policy" target="_blank" rel="noopener noreferrer">OneSignal privacy policy</a></p>
    </div>
  </section>;
}
