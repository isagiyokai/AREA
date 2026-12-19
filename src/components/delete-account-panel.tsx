"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Preflight = { ok?: boolean; blockers?: string[]; storage_objects?: number };

export default function DeleteAccountPanel({ email }: { email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [blockers, setBlockers] = useState<string[]>([]);
  const [storageCount, setStorageCount] = useState(0);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);

  async function refreshPreflight() {
    setChecking(true);
    setError("");
    try {
      const supabase = createClient();
      const { data, error: checkError } = await supabase.rpc("get_my_account_deletion_preflight");
      if (checkError) throw checkError;
      const result = data as Preflight;
      setBlockers(result.blockers ?? []);
      setStorageCount(result.storage_objects ?? 0);
    } catch {
      setError("AREA could not check your account requirements. Try again.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => { void refreshPreflight(); }, []);

  async function submit() {
    if (!email || !password || confirmation !== "DELETE" || blockers.length > 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: signedIn, error: reauthError } = await supabase.auth.signInWithPassword({ email, password });
      if (reauthError || !signedIn.session) throw new Error("Password confirmation failed. Check your password and try again.");

      const { data, error: deleteError } = await supabase.functions.invoke("delete-account", {
        body: { confirmation: "DELETE" },
      });
      if (deleteError) {
        let payload: { error?: string; blockers?: string[] } = {};
        try {
          const context = (deleteError as unknown as { context?: Response }).context;
          if (context instanceof Response) payload = await context.clone().json();
        } catch {}
        if (payload.blockers) setBlockers(payload.blockers);
        throw new Error(payload.error || "AREA could not complete account deletion. Please retry.");
      }
      if (!data?.ok) {
        if (Array.isArray(data?.blockers)) setBlockers(data.blockers);
        throw new Error(data?.error || "AREA could not complete account deletion.");
      }
      setComplete(true);
      await supabase.auth.signOut();
      router.replace("/");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Account deletion failed. Please try again.");
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  if (complete) return <section className="panel account-delete-panel"><h2>Account deleted</h2><p>Your AREA account has been deleted.</p></section>;

  return <section className="panel account-delete-panel" aria-labelledby="delete-account-title">
    <div className="mini-label">ACCOUNT CONTROL / PERMANENT ACTION</div>
    <h2 id="delete-account-title">Delete your account</h2>
    <p>This permanently removes your sign-in, profile, posts, replies, private messages, relationships and personal participation records. Financial audit entries and resolved public decisions are retained with your identity references removed.</p>
    <div className="account-delete-preflight">
      <div className="account-delete-preflight-head"><strong>Before you leave</strong><button type="button" className="text-action" onClick={() => void refreshPreflight()} disabled={checking || busy}>{checking ? "Checking…" : "Check again"}</button></div>
      {checking ? <p>Checking outstanding obligations…</p> : blockers.length ? <ul>{blockers.map(item => <li key={item}>{item}</li>)}</ul> : <p className="account-delete-clear">No active obligations are blocking deletion. {storageCount > 0 ? "Your uploaded files will be removed as part of deletion." : "No uploaded files need cleanup."}</p>}
    </div>
    {blockers.some(item => item.includes("AC balance") || item.includes("payment")) && <p className="account-delete-links">Settle or transfer your balance and check pending payments in your <a href="/wallet">wallet</a>.</p>}
    {blockers.some(item => item.includes("Wolves")) && <p className="account-delete-links">Resolve or withdraw your active case in <a href="/wolves">Wolves</a>, or finish any jury/witness duty there.</p>}
    {blockers.some(item => item.includes("Gbas Gbos")) && <p className="account-delete-links">Close your active exchange from its Street callout, or wait for it to resolve.</p>}
    {blockers.some(item => item.includes("territory")) && <p className="account-delete-links">Transfer territory ownership in <a href="/territories">Agbero</a>.</p>}
    {blockers.some(item => item.includes("community")) && <p className="account-delete-links">Transfer community ownership in <a href="/society">Communities</a>.</p>}
    <div className="account-delete-fields">
      <label>Email<input value={email} readOnly /></label>
      <label>Confirm your password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Your current password" /></label>
      <label>Type DELETE to confirm<input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" placeholder="DELETE" /></label>
    </div>
    {error && <p className="account-delete-error" role="alert">{error}</p>}
    <button type="button" className="account-delete-button" onClick={() => void submit()} disabled={busy || checking || blockers.length > 0 || !email || !password || confirmation !== "DELETE"}>
      {busy ? "Deleting account…" : "Permanently delete my account"}
    </button>
    <small>This action cannot be undone. We ask for your password again immediately before deletion.</small>
  </section>;
}
