"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PushState = "checking" | "unsupported" | "off" | "on" | "denied";

function decodeBase64Url(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return buffer;
}

function isIOSHomeScreenRequired(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return ios && !standalone;
}

export default function PushPermissionControl({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    async function inspect() {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) { if (alive) setState("unsupported"); return; }
      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) { if (alive) setState("on"); return; }
        if (alive) setState(Notification.permission === "denied" ? "denied" : "off");
      } catch {
        if (alive) setState(Notification.permission === "denied" ? "denied" : "off");
      }
    }
    void inspect();
    return () => { alive = false; };
  }, []);

  async function invoke(action: string, payload: Record<string, unknown> = {}) {
    const sb = createClient();
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) throw new Error("Sign in again before changing push settings.");
    const { data, error } = await sb.functions.invoke("area-web-push", {
      body: { action, ...payload },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function togglePush() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (state === "on") {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await invoke("unsubscribe", { endpoint: subscription.endpoint });
          await subscription.unsubscribe();
        }
        setState("off");
        setMessage("AREA push is off on this device. Browser permission remains under your control.");
        return;
      }

      if (isIOSHomeScreenRequired()) {
        setMessage("On iPhone or iPad, add AREA to your Home Screen first. Open AREA in Safari, use Share, then choose Add to Home Screen. Open the new AREA icon and enable push here.");
        return;
      }

      // This permission request is intentionally made only from this explicit user action.
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        setMessage(permission === "denied"
          ? "Notifications are blocked by your browser. Change AREA's permission in browser site settings, then try again."
          : "Notifications were not enabled. You can change your mind here at any time.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/area-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const { publicKey } = await invoke("public-key");
      if (typeof publicKey !== "string" || !publicKey) throw new Error("AREA's push key is not ready yet.");
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeBase64Url(publicKey),
        });
      }
      await invoke("subscribe", { subscription: subscription.toJSON() });
      setState("on");
      setMessage("Push is on for this device. You can turn it off here whenever you like.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update push settings. Please try again.");
      setState(Notification.permission === "denied" ? "denied" : "off");
    } finally {
      setBusy(false);
    }
  }

  const label = state === "on" ? "Turn off push" : state === "denied" ? "Permission blocked" : "Enable push notifications";
  const detail = state === "on"
    ? "AREA can alert this device when something relevant happens."
    : state === "unsupported"
      ? "This browser does not support web push. You will still see activity inside AREA."
      : state === "denied"
        ? "Allow notifications for AREA in your browser's site settings."
        : "Get timely alerts for messages, replies and important society activity. You choose; nothing is sent before you allow it.";

  return (
    <section className={compact ? "area-push-control is-compact" : "area-push-control"}>
      <div className="area-push-copy">
        <span className="area-push-mark" aria-hidden="true">⌁</span>
        <div><strong>Stay in the loop</strong><p>{detail}</p></div>
      </div>
      {state !== "unsupported" && state !== "denied" && (
        <button type="button" className={state === "on" ? "area-push-button is-on" : "area-push-button"} onClick={() => void togglePush()} disabled={busy || state === "checking"}>
          {busy ? "One moment…" : label}
        </button>
      )}
      {state === "denied" && <span className="area-push-denied">Change browser permission to enable</span>}
      {message && <p className="area-push-message" role="status" aria-live="polite">{message}</p>}
    </section>
  );
}
