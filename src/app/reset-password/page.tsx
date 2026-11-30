"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [validSession, setValidSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!active) return;
      setValidSession(!authError && Boolean(data.user));
      setReady(true);
    }).catch(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Those passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSaved(true);
      window.setTimeout(() => { window.location.href = "/account"; }, 900);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update your password. Request a fresh recovery link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="authbox">
        <Link href="/" className="brand">AREA<span>.</span></Link>
        <div className="eyebrow" style={{ marginTop: 28 }}>ACCOUNT RECOVERY</div>
        <h1>Set a new password.</h1>
        {!ready ? <p className="muted">Checking your recovery link…</p> : !validSession ? (
          <>
            <p className="muted">This recovery link is missing, expired or has already been used. Request a fresh one to continue.</p>
            <Link className="btn primary" href="/forgot-password">Request another link</Link>
          </>
        ) : (
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} />
              <span className="notice">At least 8 characters.</span>
            </div>
            <div className="field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} />
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {saved && <p className="success" role="status">Password updated. Taking you back to your account…</p>}
            <button className="btn primary" disabled={busy || saved}>{busy ? "Updating password…" : "Update password"}</button>
          </form>
        )}
        <p className="notice"><Link className="green" href="/login">Back to sign in</Link></p>
      </section>
    </main>
  );
}
