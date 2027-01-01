"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/auth-redirect-url";

type SignupStatus = { signup_open?: boolean };
type WaitlistResult = { status?: string; queue_position?: number };

export default function Signup() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ownerRecoveryCode, setOwnerRecoveryCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [waitlisted, setWaitlisted] = useState(false);

  async function joinWaitlist(supabase: ReturnType<typeof createClient>) {
    const { data, error: waitlistError } = await supabase.rpc("submit_area_waitlist", {
      p_display_name: name.trim(),
      p_username: username.trim().toLowerCase(),
      p_email: email.trim().toLowerCase(),
    });
    if (waitlistError) throw waitlistError;
    const result = data as WaitlistResult;
    if (result?.status === "signup_open") return false;
    setWaitlisted(true);
    setPassword("");
    setMessage(result?.queue_position
      ? `AREA is currently at capacity. You're on the waitlist at position #${result.queue_position}. We'll keep your place in the queue. The AREA team can use your email when the next admission batch opens.`
      : "AREA is currently at capacity. You're on the waitlist. We'll keep your place in the queue, and the AREA team can use your email when the next admission batch opens.");
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setWaitlisted(false);
    if (username.trim().toLowerCase() === "mrrobot" && !ownerRecoveryCode.trim()) {
      setError("Enter the one-time AREA owner recovery code to reclaim this reserved account.");
      setBusy(false);
      return;
    }
    try {
      const supabase = createClient();
      const { data: availability, error: availabilityError } = await supabase.rpc("get_area_signup_status");
      if (availabilityError) throw new Error("AREA couldn't verify whether admissions are open. Please retry; your account has not been created.");
      if ((availability as SignupStatus | null)?.signup_open === false) {
        if (await joinWaitlist(supabase)) return;
      }
      const { data, error: signupError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            display_name: name.trim(),
            username: username.trim().toLowerCase(),
            ...(username.trim().toLowerCase() === "mrrobot" ? { admin_recovery_code: ownerRecoveryCode.trim() } : {}),
          },
          emailRedirectTo: getAuthCallbackUrl(window.location.origin),
        },
      });
      if (signupError) {
        const reason = signupError.message || "";
        if (!/already registered|already exists/i.test(reason)) {
          const { data: latestAvailability,error:latestAvailabilityError } = await supabase.rpc("get_area_signup_status");
          if (latestAvailabilityError) console.error("AREA admission status retry failed:",latestAvailabilityError.message);
          if (!latestAvailabilityError&&(latestAvailability as SignupStatus | null)?.signup_open === false) {
            if (await joinWaitlist(supabase)) return;
          }
        }
        throw signupError;
      }
      if (data.session) {
        window.location.href = "/entry";
        return;
      }
      setMessage("Check your email and open the confirmation link. AREA will confirm your address, sign you in automatically and take you to your entry journey.");
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      if (/database error saving new user/i.test(reason) && username.trim().toLowerCase() === "mrrobot") {
        setError("AREA could not verify the owner recovery proof. The reserved account remains protected and no account was created. Do not keep retrying the same code; the recovery proof needs to be reissued.");
      } else if (/database error saving new user/i.test(reason)) {
        setError("AREA could not finish creating your account because its database rejected the signup. Your details were not accepted. Please try again later or contact the AREA team with this message.");
      } else {
        setError(reason || "Could not create your account.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth"><section className="authbox">
    <Link href="/" className="brand">AREA<span>.</span></Link>
    <div className="eyebrow" style={{ marginTop: 28 }}>Your story starts here</div>
    <h1>{waitlisted ? "Your place is held." : "Claim your corner."}</h1>
    <p className="muted">Join the people. Find your people. Make AREA yours.</p>
    {waitlisted ? <div className="area-waitlist-confirmation" role="status">
      <span className="mini-label">AREA / WAITLIST</span><p>{message}</p>
      <p className="notice">Your password was not stored. Your email and requested username are held privately so the team can manage the next admission batch.</p>
      <Link className="btn primary" href="/">Back to AREA</Link>
    </div> : <form onSubmit={submit}>
      <div className="field"><label>Display name</label><input required maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="What should people call you?" /></div>
      <div className="field"><label>Username</label><input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={username} onChange={e => setUsername(e.target.value)} placeholder="your_handle" /><span className="notice">3–24 letters, numbers or underscores.</span></div>
      <div className="field"><label>Email address</label><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
      {username.trim().toLowerCase() === "mrrobot" && <div className="field"><label>One-time owner recovery code</label><input type="password" autoComplete="off" required value={ownerRecoveryCode} onChange={e => setOwnerRecoveryCode(e.target.value)} /><span className="notice">This reserved username requires its one-time recovery code. The code is removed from your account metadata after use.</span></div>}
      <div className="field"><label>Password</label><input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /><span className="notice">At least 8 characters.</span></div>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
      <button className="btn primary" disabled={busy}>{busy ? "Checking space…" : "Join AREA"}</button>
    </form>}
    {!waitlisted && <p className="notice">Already a citizen? <Link className="green" href="/login">Sign in</Link></p>}
    <p className="notice">By joining, you agree to keep the street lively without threats, doxxing or targeted harassment.</p>
    <p className="notice"><Link href="/">← Back to AREA</Link></p>
  </section></main>;
}
