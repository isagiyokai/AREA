"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type SignupStatus = { registered_users?: number; max_users?: number; signup_open?: boolean };
type WaitlistRow = { id: string; display_name: string; requested_username: string; email: string; status: string; created_at: string; queue_position: number };

export default function AdminSignupWaitlist() {
  const [status, setStatus] = useState<SignupStatus | null>(null);
  const [rows, setRows] = useState<WaitlistRow[]>([]);
  const [capacity, setCapacity] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loaded,setLoaded]=useState(false);

  async function refresh() {
    setLoaded(false);
    const supabase = createClient();
    const [{ data: current, error: statusError }, { data: queue, error: queueError }] = await Promise.all([
      supabase.rpc("get_area_signup_status"),
      supabase.rpc("admin_get_area_waitlist"),
    ]);
    if (statusError) throw statusError;
    if (queueError) throw queueError;
    const currentStatus = (current ?? {}) as SignupStatus;
    setStatus(currentStatus);
    setCapacity(String(currentStatus.max_users ?? 0));
    setRows((queue ?? []) as WaitlistRow[]);
    setLoaded(true);
  }

  useEffect(() => { void refresh().catch(e => setError(e instanceof Error ? e.message : "Could not load signup capacity.")); }, []);

  async function save() {
    if(!loaded){setError("Current signup capacity has not loaded. Refresh before changing it.");return;}
    const value = Number(capacity);
    if (!Number.isSafeInteger(value) || value < 0 || value > 10000000) {
      setError("Enter a whole number from 0 to 10,000,000. Use 0 for unlimited.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const { error: saveError } = await createClient().rpc("admin_set_area_signup_capacity", { p_max_users: value });
      if (saveError) throw saveError;
      await refresh();
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update signup capacity.");
    } finally {
      setBusy(false);
    }
  }

  const number = (value: number) => new Intl.NumberFormat("en-NG").format(value || 0);
  return <section className="admin-signup-capacity">
    <div className="admin-panel-head"><div><span className="mini-label">ACCESS / CAPACITY CONTROL</span><h2>Registration and waitlist</h2></div><span>{!loaded?(error?"Unavailable":"Loading…"):status?.signup_open ? "Registration open" : "At capacity"}</span></div>
    <div className="admin-signup-stats">
      <article><span>REGISTERED CITIZENS</span><strong>{loaded?number(status?.registered_users ?? 0):"—"}</strong></article>
      <article><span>MAXIMUM CITIZENS</span><strong>{!loaded?"—":Number(status?.max_users ?? 0) === 0 ? "Unlimited" : number(status?.max_users ?? 0)}</strong></article>
      <article><span>WAITING</span><strong>{loaded?number(rows.length):"—"}</strong></article>
    </div>
    <div className="admin-signup-capacity-control">
      <label htmlFor="area-signup-capacity">Maximum registered citizens <small>Set to 0 for unlimited. Existing citizens are never locked out.</small></label>
      <input id="area-signup-capacity" type="number" min="0" max="10000000" step="1" value={capacity} onChange={e => setCapacity(e.target.value)} />
      <button className="btn" onClick={() => void save()} disabled={busy||!loaded}>{busy ? "Saving…" : "Save capacity"}</button>
    </div>
    {saved && <p className="admin-save-status" role="status">Capacity setting saved.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="admin-waitlist-head"><strong>WAITING LIST</strong><span>Oldest request first</span></div>
    {!loaded ? <p className="notice">{error?"Waitlist unavailable until capacity can be verified.":"Loading the waitlist…"}</p> : !rows.length ? <p className="notice">No one is waiting. Registration attempts are recorded here when the capacity limit is reached.</p> : rows.map(row => <article className="admin-waitlist-row" key={row.id}>
      <span className="admin-waitlist-position">#{row.queue_position}</span>
      <div><strong>{row.display_name}</strong><small>@{row.requested_username} · {row.email}</small><time>{new Date(row.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })}</time></div>
    </article>)}
  </section>;
}
