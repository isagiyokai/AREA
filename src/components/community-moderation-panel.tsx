"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Report = {
  report_id: string;
  target_type: "post" | "reply";
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  severity: string;
  created_at: string;
  reporter_username: string;
  target_username: string | null;
  target_content: string | null;
  target_post_id: string | null;
};

export default function CommunityModerationPanel({ communityId }: { communityId: string }) {
  const router = useRouter();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await createClient().rpc("get_area_community_moderation_queue", { p_community_id: communityId });
    if (loadError) setError(loadError.message);
    else { setError(""); setReports((data ?? []) as Report[]); }
    setLoading(false);
  }, [communityId]);

  useEffect(() => { void load(); }, [load]);

  async function update(report: Report, status: "under_review" | "resolved" | "dismissed") {
    const key = report.report_id + ":" + status;
    if (confirming !== key) { setConfirming(key); return; }
    setBusy(key); setConfirming(null); setError(""); setNotice("");
    const { error: actionError } = await createClient().rpc("moderate_area_community_report", {
      p_community_id: communityId, p_report_id: report.report_id, p_status: status,
    });
    if (actionError) setError(actionError.message);
    else {
      setNotice(status === "under_review" ? "Report moved into review." : status === "resolved" ? "Report resolved." : "Report dismissed.");
      await load();
      router.refresh();
    }
    setBusy(null);
  }

  return <section style={{ margin: "18px 0", padding: 16, border: "1px solid var(--line)", background: "var(--paper)" }} aria-label="Community moderation">
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
      <div><span className="mini-label">COMMUNITY STEWARDSHIP</span><h2 style={{ font: "700 21px Georgia,serif", margin: "7px 0 2px" }}>Moderation queue</h2></div>
      <span style={{ color: "var(--muted)", font: "10px 'Courier New',monospace" }}>{reports.length} open reports</span>
    </div>
    <p style={{ color: "var(--muted)", fontSize: 11, lineHeight: 1.6, margin: "8px 0 13px" }}>This queue contains reports about posts and replies inside this community only. Decisions update the report record; they do not silently delete content or impose a platform-wide penalty.</p>
    {error && <p role="alert" style={{ color: "var(--accent)", fontSize: 11 }}>{error}</p>}
    {notice && <p role="status" style={{ color: "var(--green)", fontSize: 11 }}>{notice}</p>}
    {loading ? <p style={{ color: "var(--muted)", fontSize: 11 }}>Loading reports…</p> : reports.length === 0 ? <p style={{ color: "var(--muted)", fontSize: 11 }}>No open reports for this community.</p> : reports.map(report => {
      const targetUrl = report.target_type === "post" ? "/p/" + report.target_id : report.target_post_id ? "/p/" + report.target_post_id : null;
      return <article key={report.report_id} style={{ borderTop: "1px solid var(--line)", padding: "13px 0", display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 12 }}>{report.reason.replaceAll("_", " ")} · {report.target_type}</strong>
          <span style={{ color: "var(--muted)", font: "10px 'Courier New',monospace" }}>{report.status.replaceAll("_", " ").toUpperCase()}</span>
        </div>
        {report.target_content && <blockquote style={{ margin: 0, padding: "9px 11px", borderLeft: "2px solid var(--line)", background: "var(--bg)", fontSize: 12, lineHeight: 1.6 }}>{report.target_content.slice(0, 360)}{report.target_content.length > 360 ? "…" : ""}</blockquote>}
        {report.details && <p style={{ margin: 0, color: "var(--muted)", fontSize: 11 }}>Report context: {report.details}</p>}
        <small style={{ color: "var(--muted)", fontSize: 10 }}>Reported by @{report.reporter_username} · {report.target_username ? "Content by @" + report.target_username + " · " : ""}{new Date(report.created_at).toLocaleString("en-NG")}</small>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
          {targetUrl && <Link className="text-action" href={targetUrl}>Open conversation ↗</Link>}
          <span style={{ flex: 1 }} />
          {(["under_review", "resolved", "dismissed"] as const).map(status => {
            const key = report.report_id + ":" + status;
            const label = status === "under_review" ? "Review" : status === "resolved" ? "Resolve" : "Dismiss";
            return <button key={status} type="button" disabled={!!busy} onClick={() => void update(report, status)} style={{ border: "1px solid var(--line)", background: "transparent", padding: "7px 9px", fontSize: 10, cursor: "pointer" }}>{busy === key ? "Working…" : confirming === key ? "Confirm " + label.toLowerCase() : label}</button>;
          })}
        </div>
      </article>;
    })}
    {confirming && <p style={{ marginBottom: 0, color: "var(--muted)", fontSize: 10 }}>Select the same action again to confirm.</p>}
  </section>;
}
