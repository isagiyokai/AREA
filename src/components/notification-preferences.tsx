"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import PushPermissionControl from "@/components/push-permission-control";
import InstallAreaControl from "@/components/install-area-control";

type Preferences = {
  social_enabled: boolean;
  arguments_enabled: boolean;
  community_enabled: boolean;
  chronicle_enabled: boolean;
  connections_enabled: boolean;
};

const categories: { key: keyof Preferences; title: string; detail: string }[] = [
  { key: "social_enabled", title: "Replies, mentions & messages", detail: "Responses to your posts, mentions and private messages" },
  { key: "arguments_enabled", title: "Gbas Gbos activity", detail: "Callouts, responses and escalation updates" },
  { key: "community_enabled", title: "Community court", detail: "Cases involving you and their final decisions" },
  { key: "chronicle_enabled", title: "Chronicle outcomes", detail: "Final outcomes of decisions you voted or discussed" },
  { key: "connections_enabled", title: "Starter connections", detail: "Updates to your starting introduction" },
];

export default function NotificationPreferences({ userId, initial }: { userId: string; initial: Preferences }) {
  const [values, setValues] = useState(initial);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<keyof Preferences | null>(null);
  const [error, setError] = useState("");
  async function toggle(key: keyof Preferences, checked: boolean) {
    const previous = values;
    const next = { ...values, [key]: checked };
    setValues(next);
    setSaving(key);
    setError("");
    const supabase = createClient();
    const { error: saveError } = await supabase.from("area_notification_preferences").upsert(
      { user_id: userId, ...next },
      { onConflict: "user_id" }
    );
    if (saveError) {
      setValues(previous);
      setError("Could not save that preference. Please try again.");
    }
    setSaving(null);
  }
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return <>
    <button type="button" className="notification-settings-launcher" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
      <span className="notification-settings-icon" aria-hidden="true">⚙</span>
      <span><strong>Notification settings</strong><small>Choose what reaches you · 5 controls</small></span>
      <span className="notification-settings-open" aria-hidden="true">↗</span>
    </button>
    {open && <div className="notification-drawer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="notification-drawer" role="dialog" aria-modal="true" aria-labelledby="notification-drawer-title">
        <div className="notification-drawer-grip" aria-hidden="true"/>
        <div className="notification-drawer-heading"><div><span className="mini-label">YOUR SIGNAL SETTINGS</span><h2 id="notification-drawer-title">What reaches you</h2></div><button type="button" className="notification-drawer-close" onClick={() => setOpen(false)} aria-label="Close notification settings">×</button></div>
        <span className="notification-save-state">{saving ? "Saving…" : "Changes save automatically"}</span>
        <InstallAreaControl />
        <PushPermissionControl />
        <div className="notification-preference-list">
          {categories.map(category => <label className="notification-preference" key={category.key}>
            <span><strong>{category.title}</strong><small>{category.detail}</small></span>
            <input type="checkbox" checked={values[category.key]} disabled={saving !== null} onChange={event => void toggle(category.key, event.target.checked)} />
          </label>)}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="notification-preference-note">Turning a category off stops new notifications in that category. It does not delete your existing notification history.</p>
      </section>
    </div>}
  </>;
}
