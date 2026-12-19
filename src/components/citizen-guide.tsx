"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const steps = [
  { label: "Know your place", title: "Your identity and starting point", body: "Your profile shows your class, grade and standing. Your starting class is decided by the entry roll; your innate ability is personal and does not change the dice odds.", href: "/account", action: "View your account", tip: "You can return to your profile whenever you want." },
  { label: "Meet the Street", title: "Start where the people are", body: "The Street is AREA’s public square. Read a few conversations, react, reply, or publish something worth responding to. Your grade grows from meaningful participation, not from buying AC.", href: "/#feed", action: "Visit the Street", tip: "You do not need to post immediately. Lurk, read and get a feel for the place." },
  { label: "Find your people", title: "Explore people and communities", body: "Explore citizens, follow people whose conversations interest you, and join communities where you have something to contribute. Your circle shapes what you see.", href: "/explore", action: "Explore AREA", tip: "Keep the public Street in your orbit; communities are not the whole society." },
  { label: "Understand AC", title: "Your wallet and the market", body: "AC is AREA’s internal currency. Check your balance and ledger before spending, send AC to another citizen when you choose, and browse the Market. Items are cosmetic or privilege-based as described; AC cannot buy grade progression.", href: "/wallet", action: "Open your wallet", tip: "Never spend because a screen pressures you. Check the item and its price first." },
  { label: "Discover territory", title: "Territories have rules and leadership", body: "Review a territory’s passage charter before entering. Open territories allow free movement. Tollbound territories can require dues or non-cash obligations before you leave. Members can challenge leadership under the published rules.", href: "/territories", action: "Review territories", tip: "You can use the rest of AREA even if you are not inside a territory." },
  { label: "See the society", title: "Disagreement, justice and history", body: "Gbas Gbos structures accepted arguments. Wolves handles community reports and civic decisions. The Chronicle records events and outcomes. Read the rules and costs before taking part.", href: "/gbas-gbos", action: "Explore Gbas Gbos", tip: "Disagree without threats, doxxing or targeted harassment. You can leave a conversation." },
];

const STORAGE_KEY = "area:first-citizen-guide:v1";

export default function CitizenGuide({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!signedIn || pathname.startsWith("/entry") || pathname.startsWith("/login") || pathname.startsWith("/signup")) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) setOpen(true);
      else {
        const parsed = JSON.parse(saved) as { step?: number; dismissed?: boolean; completed?: boolean };
        setStep(Math.max(0, Math.min(steps.length - 1, parsed.step ?? 0)));
        if (!parsed.dismissed && !parsed.completed) setOpen(true);
      }
    } catch {
      setOpen(true);
    }
    setReady(true);
  }, [signedIn, pathname]);

  function save(nextStep: number, dismissed = false, completed = false) {
    const bounded = Math.max(0, Math.min(steps.length - 1, nextStep));
    setStep(bounded);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: bounded, dismissed, completed })); } catch {}
  }

  if (!signedIn || pathname.startsWith("/entry") || pathname.startsWith("/login") || pathname.startsWith("/signup")) return null;
  const current = steps[step];

  return <>
    <button type="button" className="area-guide-launcher" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="area-citizen-guide">
      <span aria-hidden="true">?</span><span>AREA guide</span>
    </button>
    {open && ready && <div className="area-guide-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="area-guide-panel" id="area-citizen-guide" role="dialog" aria-modal="true" aria-labelledby="area-guide-title">
        <div className="area-guide-top"><span className="mini-label">YOUR FIRST DAYS IN AREA</span><button type="button" className="area-guide-close" onClick={() => setOpen(false)} aria-label="Close guide">×</button></div>
        <div className="area-guide-progress" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((item, index) => <button key={item.label} type="button" aria-label={`Go to ${item.label}`} aria-current={index === step ? "step" : undefined} className={index < step ? "done" : index === step ? "active" : ""} onClick={() => save(index)} />)}
        </div>
        <span className="area-guide-step">STEP {String(step + 1).padStart(2, "0")} / 0{steps.length} · {current.label.toUpperCase()}</span>
        <h2 id="area-guide-title">{current.title}</h2>
        <p className="area-guide-copy">{current.body}</p>
        <div className="area-guide-tip"><strong>GOOD TO KNOW</strong><p>{current.tip}</p></div>
        <Link className="btn primary area-guide-action" href={current.href} onClick={() => { save(Math.min(step + 1, steps.length - 1), true, step === steps.length - 1); setOpen(false); }}>{current.action} ↗</Link>
        <div className="area-guide-controls">
          <button type="button" disabled={step === 0} onClick={() => save(step - 1)}>← Back</button>
          {step < steps.length - 1
            ? <button type="button" onClick={() => save(step + 1)}>Next step →</button>
            : <button type="button" onClick={() => { save(0, true, true); setOpen(false); }}>Finish guide ✓</button>}
        </div>
        <button type="button" className="area-guide-later" onClick={() => { save(step, true); setOpen(false); }}>Close for now · reopen from AREA guide</button>
      </section>
    </div>}
  </>;
}
