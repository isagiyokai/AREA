"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import PushPermissionControl from "@/components/push-permission-control";
import InstallAreaControl from "@/components/install-area-control";

const steps = [
  {
    label: "Know your place",
    title: "Your identity and starting point",
    body: "Your profile shows your class, grade and standing. Your class comes from the entry roll; your innate ability is personal and does not change the dice odds.",
    href: "/account",
    action: "View your account",
    tip: "Your starting point matters, but it does not decide every story you can make here.",
  },
  {
    label: "Meet the Street",
    title: "Start where the people are",
    body: "The Street is AREA’s public square. Read conversations, react, reply or publish something worth responding to. Meaningful participation—not buying AC—is what builds your standing.",
    href: "/#feed",
    action: "Visit the Street",
    tip: "You do not need to post immediately. Lurk, read and get a feel for the place.",
  },
  {
    label: "Find your people",
    title: "Explore citizens and communities",
    body: "Follow people whose conversations interest you and join communities where you have something to contribute. Communities add local identity; they do not replace the wider society.",
    href: "/explore",
    action: "Explore AREA",
    tip: "Keep the public Street in your orbit. Interesting connections often begin outside your usual circle.",
  },
  {
    label: "Understand AC",
    title: "Your wallet and the Market",
    body: "AC is AREA’s internal currency. Check your balance and ledger before spending or transferring. Read each item’s price and terms; AC cannot buy grade progression.",
    href: "/wallet",
    action: "Open your wallet",
    tip: "Never spend because a screen pressures you. Check the item and its price first.",
  },
  {
    label: "Discover territory",
    title: "Territories have rules and leadership",
    body: "Read a territory’s passage charter before entering. Open territories allow free movement. Tollbound territories can require dues or non-cash obligations before exit. Members can challenge leadership under published rules.",
    href: "/territories",
    action: "Review territories",
    tip: "Territory rules affect membership there—not your ability to use the rest of AREA.",
  },
  {
    label: "See the society",
    title: "Public life has memory and consequences",
    body: "The Commons is for society-wide conversation. Events bring citizens together. Gbas Gbos is for arguments; Wolves handles community reports and civic decisions; the Chronicle records history and outcomes.",
    href: "/gbas-gbos",
    action: "Explore Gbas Gbos",
    tip: "Read the current rules and costs before escalating a dispute. You can step away from a conversation.",
  },
  {
    label: "Voice is opt-in",
    title: "Your microphone has a sleep switch",
    body: "Browser microphone permission is not the same as recording. Open Status, then tap Speak only when you want one short voice command. It sleeps after one phrase or seven seconds, and closing Status stops it.",
    href: "/account",
    action: "Open account settings",
    tip: "AREA never needs an always-listening microphone to use your status window.",
  },
  {
    label: "Stay connected",
    title: "Keep your place close",
    body: "Choose whether AREA can reach you when a message or important moment happens. Your browser will ask before allowing notifications. You can change this later in Account settings.",
    href: "/account",
    action: "Open account settings",
    tip: "Push is optional. AREA still works if you say no.",
  },
];

const STORAGE_KEY = "area:first-citizen-guide:v2";

type GuideProgress = { step?: number; dismissed?: boolean; completed?: boolean };

export default function CitizenGuide({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const autoOpenedRef = useRef(false);

  const eligible = !pathname.startsWith("/entry")
    && !pathname.startsWith("/login")
    && !pathname.startsWith("/signup")
    && !pathname.startsWith("/auth");

  useEffect(() => {
    if (!signedIn || !eligible || autoOpenedRef.current) return;
    autoOpenedRef.current = true;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setOpen(true);
      } else {
        const parsed = JSON.parse(saved) as GuideProgress;
        const bounded = Math.max(0, Math.min(steps.length - 1, parsed.step ?? 0));
        setStep(bounded);
        if (!parsed.dismissed && !parsed.completed) setOpen(true);
      }
    } catch {
      setOpen(true);
    }
    setReady(true);
  }, [signedIn, eligible]);

  const save = useCallback((nextStep: number, dismissed = false, completed = false) => {
    const bounded = Math.max(0, Math.min(steps.length - 1, nextStep));
    setStep(bounded);
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ step: bounded, dismissed, completed } satisfies GuideProgress),
      );
    } catch {
      // The guide remains usable when browser storage is unavailable.
    }
  }, []);

  const closeGuide = useCallback(() => {
    save(step, true);
    setOpen(false);
  }, [save, step]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!signedIn || !eligible) return null;
  const current = steps[step];

  function handlePanelKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeGuide();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <>
      <button
        type="button"
        className="area-guide-launcher"
        onClick={() => open ? closeGuide() : setOpen(true)}
        aria-expanded={open}
        aria-controls="area-citizen-guide"
      >
        <span aria-hidden="true">?</span>
        <span>AREA guide</span>
      </button>

      {open && ready && (
        <div
          className="area-guide-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeGuide();
          }}
        >
          <section
            ref={panelRef}
            className="area-guide-panel"
            id="area-citizen-guide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="area-guide-title"
            aria-describedby="area-guide-copy"
            tabIndex={-1}
            onKeyDown={handlePanelKeyDown}
          >
            <div className="area-guide-top">
              <span className="mini-label">YOUR FIRST DAYS IN AREA</span>
              <button
                type="button"
                className="area-guide-close"
                onClick={closeGuide}
                aria-label="Close guide"
              >
                ×
              </button>
            </div>

            <div className="area-guide-progress" aria-label={`Step ${step + 1} of ${steps.length}`}>
              {steps.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  aria-label={`Go to ${item.label}`}
                  aria-current={index === step ? "step" : undefined}
                  className={index < step ? "done" : index === step ? "active" : ""}
                  onClick={() => save(index)}
                />
              ))}
            </div>

            <span className="area-guide-step">
              STEP {String(step + 1).padStart(2, "0")} / 0{steps.length} · {current.label.toUpperCase()}
            </span>
            <h2 id="area-guide-title">{current.title}</h2>
            <p className="area-guide-copy" id="area-guide-copy">{current.body}</p>
            {step === steps.length - 2 && <button type="button" className="area-guide-voice-action" onClick={() => window.dispatchEvent(new Event("area:open-status"))}>Open Status · microphone stays asleep ↗</button>}
            {step === steps.length - 1 && <><InstallAreaControl compact /><PushPermissionControl compact /></>}
            <div className="area-guide-tip">
              <strong>GOOD TO KNOW</strong>
              <p>{current.tip}</p>
            </div>

            <Link
              className="btn primary area-guide-action"
              href={current.href}
              onClick={() => {
                const lastStep = step === steps.length - 1;
                save(lastStep ? step : step + 1, true, lastStep);
                setOpen(false);
              }}
            >
              {current.action} ↗
            </Link>

            <div className="area-guide-controls">
              <button type="button" disabled={step === 0} onClick={() => save(step - 1)}>
                ← Back
              </button>
              {step < steps.length - 1 ? (
                <button type="button" onClick={() => save(step + 1)}>
                  Next step →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    save(0, true, true);
                    setOpen(false);
                  }}
                >
                  Finish guide ✓
                </button>
              )}
            </div>
            <button type="button" className="area-guide-later" onClick={closeGuide}>
              Close for now · reopen from AREA guide
            </button>
          </section>
        </div>
      )}
    </>
  );
}
