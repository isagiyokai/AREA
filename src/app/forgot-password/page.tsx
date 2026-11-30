"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSent(false);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) throw error;
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send a recovery email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="authbox">
        <Link href="/" className="brand">AREA<span>.</span></Link>
        <div className="eyebrow" style={{ marginTop: 28 }}>ACCOUNT RECOVERY</div>
        <h1>Find your way back.</h1>
        <p className="muted">Enter the email address attached to your AREA account. We'll send a password reset link if an account matches.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="recovery-email">Email address</label>
            <input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {sent && <p className="success" role="status">If an account matches that address, a recovery link is on its way. Check your inbox and spam folder.</p>}
          <button className="btn primary" disabled={busy}>{busy ? "Sending link…" : "Send recovery link"}</button>
        </form>
        <p className="notice"><Link className="green" href="/login">← Back to sign in</Link></p>
      </section>
    </main>
  );
}
