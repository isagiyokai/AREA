"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
  return <section className="panel notification-preferences">
    <div className="notifications-heading"><div><span className="mini-label">YOUR SIGNAL SETTINGS</span><h2 className="heading">What reaches you</h2></div><span className="notification-save-state">{saving ? "Saving…" : "Changes save automatically"}</span></div>
    <div className="notification-preference-list">
      {categories.map(category => <label className="notification-preference" key={category.key}>
        <span><strong>{category.title}</strong><small>{category.detail}</small></span>
        <input type="checkbox" checked={values[category.key]} disabled={saving !== null} onChange={event => void toggle(category.key, event.target.checked)} />
      </label>)}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <p className="notification-preference-note">Turning a category off stops new notifications in that category. It does not delete your existing notification history.</p>
  </section>;
}
