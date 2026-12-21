"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Mode = "post" | "poll";

export default function AreaCreateLauncher({ open, onClose, onStatus }: { open: boolean; onClose: () => void; onStatus: () => void }) {
  const router = useRouter();
  const [composerOpen, setComposerOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("post");
  const [content, setContent] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [duration, setDuration] = useState("3");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [publishedPostId, setPublishedPostId] = useState<string | null>(null);
  const [publishedLabel, setPublishedLabel] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  const firstFieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open || composerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, composerOpen, onClose]);

  useEffect(() => {
    if (!composerOpen) return;
    const dialog = dialogRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstFieldRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) { setComposerOpen(false); return; }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]'));
      if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [composerOpen]);

  function closeComposer() {
    if (busy) return;
    setComposerOpen(false);
    setError("");
  }

  async function publish() {
    const text = content.trim();
    if (!text || text.length > 500) return;
    const pollOptions = options.map(value => value.trim()).filter(Boolean);
    if (mode === "poll" && (pollOptions.length < 2 || pollOptions.length > 4 || new Set(pollOptions.map(value => value.toLowerCase())).size !== pollOptions.length)) {
      setError("A poll needs 2–4 different options.");
      return;
    }
    setBusy(true);
    busyRef.current = true;
    setError("");
    try {
      const sb = createClient();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Your session has expired. Sign in again.");
      let postId: string | null = null;
      if (mode === "poll") {
        const endsAt = duration === "0" ? null : new Date(Date.now() + Number(duration) * 86400000).toISOString();
        const { data, error: pollError } = await sb.rpc("publish_area_poll", {
          p_content: text,
          p_options: pollOptions,
          p_ends_at: endsAt,
          p_community_id: null,
        });
        if (pollError) throw pollError;
        postId = typeof data === "string" ? data : null;
      } else {
        const { data, error: postError } = await sb.from("posts").insert({ author_id: user.id, content: text }).select("id").single();
        if (postError) throw postError;
        postId = data?.id ?? null;
      }
      if (!postId) throw new Error("AREA could not confirm the publication. Check the Street before retrying.");
      setPublishedPostId(postId);
      setPublishedLabel(mode === "poll" ? "Poll published" : "Post published");
      setContent("");
      setOptions(["", ""]);
      setDuration("3");
      setMode("post");
      setComposerOpen(false);
      onClose();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return <>
    {open && <><button type="button" className="area-drone-dismiss" aria-hidden="true" tabIndex={-1} onClick={onClose} /><div id="area-drone-quick-actions" className="area-drone-launcher" role="group" aria-label="Quick actions">
      <button type="button" className="area-drone-orb" onClick={onStatus}>
        <span className="area-drone-orb-icon" aria-hidden="true">◉</span>
        <span><strong>Status</strong><small>Your citizen record</small></span>
      </button>
      <button type="button" className="area-drone-orb" onClick={() => { setComposerOpen(true); setError(""); onClose(); }}>
        <span className="area-drone-orb-icon" aria-hidden="true">＋</span>
        <span><strong>Create</strong><small>Post or poll</small></span>
      </button>
      <Link href="/events#event-create" className="area-drone-orb" onClick={onClose}>
        <span className="area-drone-orb-icon" aria-hidden="true">◎</span>
        <span><strong>Gather</strong><small>Host a meetup</small></span>
      </Link>
    </div></>}
    {publishedPostId && <div className="area-create-success" role="status" aria-live="polite"><strong>{publishedLabel}</strong><Link href={"/p/" + publishedPostId}>View on the Street ↗</Link><button type="button" onClick={() => { setPublishedPostId(null); setPublishedLabel(""); }} aria-label="Dismiss publication confirmation">×</button></div>}
    {composerOpen && <div className="area-create-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeComposer(); }}>
      <section ref={dialogRef} className="area-create-dialog" role="dialog" aria-modal="true" aria-labelledby="area-create-title">
        <header className="area-create-head">
          <div><span className="mini-label">AREA / THE STREET</span><h2 id="area-create-title">Put something out there.</h2></div>
          <button type="button" onClick={closeComposer} disabled={busy} aria-label="Close composer">×</button>
        </header>
        <div className="area-create-tabs" role="tablist" aria-label="Choose what to create">
          <button type="button" role="tab" aria-selected={mode === "post"} className={mode === "post" ? "is-active" : ""} onClick={() => { setMode("post"); setError(""); }}>Post</button>
          <button type="button" role="tab" aria-selected={mode === "poll"} className={mode === "poll" ? "is-active" : ""} onClick={() => { setMode("poll"); setError(""); }}>Poll</button>
        </div>
        <textarea ref={firstFieldRef} className="area-create-text" value={content} onChange={event => setContent(event.target.value)} maxLength={500} rows={4} placeholder={mode === "poll" ? "Ask the street a question…" : "Drop the gist. Keep it real…"} />
        <div className="area-create-hints"><span>@mention a citizen</span><span>#start a topic</span><span>{content.length}/500</span></div>
        {mode === "poll" && <div className="area-create-poll">
          <div className="area-create-poll-heading"><strong>Put it to the street</strong><span>2–4 options</span></div>
          {options.map((option, index) => <div className="area-create-option" key={index}>
            <span>{index + 1}</span>
            <input value={option} maxLength={80} placeholder={"Option " + (index + 1)} onChange={event => setOptions(current => current.map((item, i) => i === index ? event.target.value : item))} />
            {options.length > 2 && <button type="button" aria-label={"Remove option " + (index + 1)} onClick={() => setOptions(current => current.filter((_, i) => i !== index))}>×</button>}
          </div>)}
          {options.length < 4 && <button className="area-create-add-option" type="button" onClick={() => setOptions(current => [...current, ""])}>+ Add another option</button>}
          <label className="area-create-duration">Poll closes
            <select value={duration} onChange={event => setDuration(event.target.value)}>
              <option value="1">In 24 hours</option><option value="3">In 3 days</option><option value="7">In 7 days</option><option value="0">Never</option>
            </select>
          </label>
        </div>}
        {error && <p className="area-create-error" role="alert">{error}</p>}
        <footer className="area-create-foot"><span>{mode === "poll" ? "A poll belongs to the public Street." : "Your post will appear on the public Street."}</span><button type="button" className="btn primary" disabled={busy || !content.trim() || (mode === "poll" && options.filter(value => value.trim()).length < 2)} onClick={() => void publish()}>{busy ? "Publishing…" : mode === "poll" ? "Publish poll ↗" : "Post to AREA ↗"}</button></footer>
      </section>
    </div>}
  </>;
}
