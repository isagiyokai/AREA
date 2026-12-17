"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AcWalletPanel from "@/components/ac-wallet-panel";

type Citizen = { username: string; display_name: string; area_class: string | null; area_grade: string | null; area_entry_tier: string | null };
type Standing = { standing_title: string | null; standing_rank: number | null; standing_points: number | null; yard_title: string | null; yard_rank: number | null; influence_title: string | null; influence_rank: number | null };
type Promotion = { next_grade: string; progress_percent: number; qualified_posts: number; qualified_replies: number; active_days: number; distinct_responders: number; achievements: number; educated_endorsements: number; is_paused: boolean; pause_reason: string | null };
type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>>; resultIndex: number };
type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };

const fmt = (value: number) => new Intl.NumberFormat("en-NG").format(value || 0);

export default function StatusWindow({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"status" | "wallet">("status");
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [promotion, setPromotion] = useState<Promotion | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const voiceEnabled = useRef(false);
  const wasOpen = useRef(false);

  const loadStatus = useCallback(async () => {
    if (!signedIn) return;
    setLoading(true);
    const sb = createClient();
    const { data: auth } = await sb.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) { setLoading(false); return; }
    const [profileResult, walletResult, standingResult, promotionResult] = await Promise.all([
      sb.from("profiles").select("username,display_name,area_class,area_grade,area_entry_tier").eq("id", userId).maybeSingle(),
      sb.rpc("get_my_ac_wallet"),
      sb.from("citizen_standing").select("standing_title,standing_rank,standing_points,yard_title,yard_rank").eq("user_id", userId).maybeSingle(),
      sb.from("area_grade_promotion_progress").select("next_grade,progress_percent,qualified_posts,qualified_replies,active_days,distinct_responders,achievements,educated_endorsements,is_paused,pause_reason").eq("user_id", userId).maybeSingle(),
    ]);
    setCitizen(profileResult.data as Citizen | null);
    const wallet = walletResult.data as { balance_ac?: number } | null;
    setBalance(typeof wallet?.balance_ac === "number" ? wallet.balance_ac : null);
    setStanding(standingResult.data as Standing | null);
    setPromotion(promotionResult.data as Promotion | null);
    setLoading(false);
  }, [signedIn]);

  useEffect(() => { if (open && !citizen) void loadStatus(); }, [open, citizen, loadStatus]);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) triggerRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const dialog = dialogRef.current;
    dialog?.focus();
    const manageDialog = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); return; }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", manageDialog);
    return () => window.removeEventListener("keydown", manageDialog);
  }, [open]);

  const stopVoice = useCallback(() => {
    voiceEnabled.current = false;
    recognition.current?.stop();
    recognition.current = null;
    setVoiceOn(false);
  }, []);

  const startVoice = useCallback(() => {
    const speechWindow = window as SpeechWindow;
    const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) { setVoiceMessage("Voice trigger is not supported in this browser. Tap the floating Status icon."); return; }
    if (recognition.current) { stopVoice(); return; }
    const engine = new Constructor();
    engine.lang = "en-NG";
    engine.continuous = true;
    engine.interimResults = true;
    voiceEnabled.current = true;
    engine.onresult = (event) => {
      const spoken = Array.from({ length: event.results.length - event.resultIndex }, (_, index) => event.results[event.resultIndex + index]?.[0]?.transcript ?? "").join(" ").toLowerCase();
      const normalized = spoken.replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
      if (/\b(status|stat us|status window|my status)\b/.test(normalized)) {
        setOpen(true);
        setVoiceMessage("Status opened.");
      }
    };
    engine.onerror = () => {
      voiceEnabled.current = false;
      recognition.current = null;
      setVoiceOn(false);
      setVoiceMessage("Voice access stopped. Check microphone permission or use the Status button.");
    };
    engine.onend = () => {
      if (voiceEnabled.current && recognition.current === engine) {
        try { engine.start(); } catch { /* Browser is already restarting the recognizer. */ }
      }
    };
    recognition.current = engine;
    try { engine.start(); setVoiceOn(true); setVoiceMessage("Listening for “Status” · English (Nigeria)"); }
    catch { recognition.current = null; voiceEnabled.current = false; setVoiceOn(false); setVoiceMessage("Could not start the microphone. Check browser permission."); }
  }, [stopVoice]);

  useEffect(() => () => {
    voiceEnabled.current = false;
    recognition.current?.stop();
  }, []);

  if (!signedIn) return null;

  return <>
    <div className="area-status-controls">
      <button ref={triggerRef} type="button" className={voiceOn ? "area-status-drone is-listening" : "area-status-drone"} onClick={() => { setView("status"); setOpen(true); }} aria-label="Open citizen status" aria-haspopup="dialog" aria-expanded={open} title={voiceOn ? "Citizen status · voice active" : "Citizen status"}>
        <span className="area-status-drone-logo" aria-hidden="true">⌘</span>
        <span className="area-status-drone-signal" aria-hidden="true" />
      </button>
    </div>
    {open && <div className="area-status-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={dialogRef} tabIndex={-1} className={view === "wallet" ? "area-status-window is-wallet-view" : "area-status-window"} role="dialog" aria-modal="true" aria-labelledby="area-status-title">
        <div className="area-status-topline"><span>AREA SYSTEM / CITIZEN RECORD</span><button type="button" onClick={() => setOpen(false)} aria-label="Close status window">×</button></div>
        <header className="area-status-heading"><div><span className="area-status-overline">PERSONAL STATUS</span><h2 id="area-status-title">STATUS<span>.</span></h2></div><span className="area-status-live"><i/> ACTIVE PROFILE</span></header>
        {view === "wallet" ? <div className="area-status-wallet-view"><button type="button" className="area-status-back" onClick={() => setView("status")}>← STATUS OVERVIEW</button><AcWalletPanel initialWallet={null} paymentsEnabled={false} compact />\n          <button type="button" className="area-status-full-wallet" onClick={() => { setOpen(false); router.push("/wallet"); }}>Manage full wallet ↗</button></div> : <>
        <div className="area-status-voice-row">
          <div><strong>VOICE ACCESS</strong><span>{voiceOn ? "Listening for the Status command" : "Voice command is optional"}</span></div>
          <button type="button" className={voiceOn ? "area-status-voice-toggle is-listening" : "area-status-voice-toggle"} onClick={startVoice} aria-pressed={voiceOn}>
            <span className="area-status-voice-indicator" aria-hidden="true" />{voiceOn ? "Disable voice" : "Enable voice"}
          </button>
        </div>
        {voiceMessage && <p className="area-status-voice-message" role="status" aria-live="polite">{voiceMessage}</p>}
        {loading ? <div className="area-status-loading">Synchronising citizen record…</div> : <>
          <div className="area-status-identity"><div className="area-status-avatar">{(citizen?.display_name || "A").slice(0,1).toUpperCase()}</div><div><strong>{citizen?.display_name || "Citizen"}</strong><span>@{citizen?.username || "unknown"}</span></div><span className="area-status-class">{(citizen?.area_class || "UNCLASSIFIED").toUpperCase()}</span></div>
          <div className="area-status-grid">
            <article><span>CLASS / GRADE</span><strong>{citizen?.area_class || "Unclassified"}</strong><small>{citizen?.area_grade || "Grade pending"}</small></article>
            <article><span>AVAILABLE AC</span><strong>{balance === null ? "—" : fmt(balance)}</strong><small>Internal currency</small></article>
            <article><span>STREET STANDING</span><strong>{standing?.standing_title || "New voice"}</strong><small>{standing?.standing_points ?? 0} points · Rank #{standing?.standing_rank ?? "—"}</small></article>
            <article><span>YARD STANDING</span><strong>{standing?.yard_title || "New to the yard"}</strong><small>Rank #{standing?.yard_rank ?? "—"}</small></article>
          </div>
          <div className="area-status-promotion"><div className="area-status-promotion-head"><span>NEXT PROMOTION</span><strong>{promotion?.next_grade || "Progress record"}</strong><b>{promotion ? `${promotion.progress_percent}%` : "—"}</b></div><div className="area-status-promotion-track"><span style={{ width: `${Math.max(0, Math.min(100, promotion?.progress_percent ?? 0))}%` }} /></div><div className="area-status-promotion-stats"><span>{promotion?.qualified_posts ?? 0} posts</span><span>{promotion?.qualified_replies ?? 0} replies</span><span>{promotion?.active_days ?? 0} active days</span><span>{promotion?.distinct_responders ?? 0} people engaged</span><span>{promotion?.achievements ?? 0} marks</span><span>{promotion?.educated_endorsements ?? 0} educated reactions</span></div>{promotion?.is_paused && <small>{promotion.pause_reason || "Progress is paused."}</small>}</div>
          <div className="area-status-bottom"><span>ENTRY / {(citizen?.area_entry_tier || "PENDING").toUpperCase()}</span><span>RECORD / LIVE DATA</span></div>
          <nav className="area-status-links" aria-label="Status shortcuts"><Link href={"/u/" + encodeURIComponent(citizen?.username || "")} onClick={() => setOpen(false)}>View profile ↗</Link><button type="button" className="area-status-wallet-open" onClick={() => setView("wallet")}>Open wallet ↗</button><Link href="/leaderboard" onClick={() => setOpen(false)}>Rankings ↗</Link></nav>
        </>}

        </>}
        {view === "status" && <p className="area-status-footnote">{voiceOn ? "Say “Status” at any time to reopen this window. Voice recognition can be stopped here." : "Enable voice access to open this window by saying “Status”. Microphone permission is requested only when you enable it."}</p>}      </section>
    </div>}
  </>;
}
