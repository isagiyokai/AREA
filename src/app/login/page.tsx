"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/entry";
  return value;
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "confirmation") {
      setError("That confirmation or recovery link is invalid or expired. Request a fresh link and try again.");
    }
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      const requestedNext = new URLSearchParams(window.location.search).get("next");
      window.location.href = safeNextPath(requestedNext);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="authbox">
        <Link href="/" className="brand">AREA<span>.</span></Link>
        <div className="eyebrow" style={{ marginTop: 28 }}>Welcome back, citizen</div>
        <h1>Enter your AREA.</h1>
        <p className="muted">The gist has been going on without you.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {message && <p className="success" role="status">{message}</p>}
          <button className="btn primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="notice"><Link className="green" href="/forgot-password">Forgot your password?</Link></p>
        <p className="notice">New to the street? <Link className="green" href="/signup">Create your account</Link></p>
        <p className="notice"><Link href="/">← Back to AREA</Link></p>
      </section>
    </main>
  );
}
