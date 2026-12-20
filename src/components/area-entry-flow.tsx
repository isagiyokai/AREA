"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Answers = { q1: string; q2: string; q3: string };
type Awakening = { ability_key: string; ability_name: string; ability_description: string };
type Encounter = { reward_ac: number; title: string; description: string };
type RollResult = {
  dice_face?: number;
  already_rolled?: boolean;
  area_class: "slums" | "lapo" | "nepo";
  area_grade: string;
  starting_ac: number;
  wallet_balance_ac?: number;
  encounter?: Encounter | null;
};

const questions = [
  {
    key: "q1" as const,
    prompt: "A plan changes at the last minute. What do you notice first?",
    options: [
      ["move", "Who still has room to act"],
      ["observe", "What shifted underneath it"],
      ["pattern", "Which part can still be saved"],
    ],
  },
  {
    key: "q2" as const,
    prompt: "A group is going in circles. What would you do without being asked?",
    options: [
      ["lead", "Give everyone a next step"],
      ["connect", "Find the point they agree on"],
      ["route", "Try a different angle"],
    ],
  },
  {
    key: "q3" as const,
    prompt: "You inherit a messy situation. Where do you start?",
    options: [
      ["protect", "Keep the important thing from breaking"],
      ["understand", "Find out how it got here"],
      ["rebuild", "Make a better arrangement"],
    ],
  },
];

const reflections = [
  ["will", "The moment I almost quit but didn't"],
  ["knowledge", "The thing I noticed too late"],
  ["people", "Someone I should have stood beside"],
  ["change", "A path I kept taking after it stopped working"],
] as const;

const dieGlyphs = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

const classCopy = {
  slums: "You start with the street and the choices you make from here.",
  lapo: "You have a little backing. What you do with it is yours to decide.",
  nepo: "You enter with a stronger starting position. The society is still yours to shape.",
};

const fmt = (value: number) => new Intl.NumberFormat("en-NG").format(value);

export default function AreaEntryFlow({ initialState }: { initialState?: { awakening?: Awakening | null; roll?: RollResult | null } }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>({ q1: "", q2: "", q3: "" });
  const [reflection, setReflection] = useState("");
  const [awakening, setAwakening] = useState<Awakening | null>(initialState?.awakening ?? null);
  const [result, setResult] = useState<RollResult | null>(initialState?.roll ?? null);
  const [step, setStep] = useState<"instinct" | "reflection" | "awakening" | "reveal">(initialState?.roll ? "reveal" : initialState?.awakening ? "awakening" : "instinct");
  const [busy, setBusy] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [rollChoice, setRollChoice] = useState<"manual" | "automatic" | null>(null);
  const [error, setError] = useState("");

  async function awaken() {
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await createClient().rpc("complete_area_awakening", {
        p_survey: Object.fromEntries(Object.entries(answers).filter(([, value]) => value)),
        p_reflection_key: reflection || null,
      });
      if (rpcError) throw rpcError;
      setAwakening(data as Awakening);
      setStep("awakening");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your awakening could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function roll(choice: "manual" | "automatic") {
    setBusy(true);
    setRolling(true);
    setRollChoice(choice);
    setError("");
    try {
      const [response] = await Promise.all([
        createClient().rpc("roll_area_entry_class"),
        new Promise(resolve => setTimeout(resolve, 850)),
      ]);
      const { data, error: rpcError } = response;
      if (rpcError) throw rpcError;
      setResult(data as RollResult);
      setStep("reveal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The dice could not be rolled. Try again.");
    } finally {
      setRolling(false);
      setBusy(false);
    }
  }

  return (
    <section className="area-entry-flow">
      <div className="area-entry-progress" aria-label="Entry progress">
        <span className={step === "instinct" ? "active" : "done"}>01 / INSTINCT</span>
        <span className={["reflection", "awakening", "reveal"].includes(step) ? "active" : ""}>02 / AWAKENING</span>
        <span className={step === "reveal" ? "active" : ""}>03 / THE DICE</span>
      </div>

      {step === "instinct" && (
        <>
          <span className="mini-label">A QUICK READ · ABOUT 10 SECONDS</span>
          <h2>How do you move?</h2>
          <p className="area-entry-intro">This is not a test or diagnosis. Your answers only add small hints to a chance-based reveal; any ability can still appear. Skipping is fine.</p>
          <div className="area-entry-questions">
            {questions.map((question, index) => (
              <fieldset className="area-entry-question" key={question.key}>
                <legend><span>0{index + 1}</span>{question.prompt}</legend>
                <div className="area-entry-options">
                  {question.options.map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={answers[question.key] === value ? "area-entry-option selected" : "area-entry-option"}
                      aria-pressed={answers[question.key] === value}
                      onClick={() => setAnswers((current) => ({ ...current, [question.key]: value }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="area-entry-actions">
            <button className="btn secondary" onClick={() => setStep("reflection")}>Skip questions</button>
            <button className="btn primary" onClick={() => setStep("reflection")}>Continue ↗</button>
          </div>
        </>
      )}

      {step === "reflection" && (
        <>
          <span className="mini-label">ONE LAST QUESTION</span>
          <h2>When everything else is stripped away, what do you reach for first?</h2>
          <p className="area-entry-intro">Choose the memory that feels closest, or let chance decide. No answer guarantees a particular ability, and none changes your class roll.</p>
          <div className="area-entry-reflections">
            {reflections.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={reflection === value ? "area-entry-reflection selected" : "area-entry-reflection"}
                aria-pressed={reflection === value}
                onClick={() => setReflection(value)}
              >
                {label}<span>{reflection === value ? "SELECTED" : "↗"}</span>
              </button>
            ))}
          </div>
          <div className="area-entry-actions">
            <button className="btn secondary" onClick={() => setStep("instinct")}>Back</button>
            <button className="btn primary" disabled={busy} onClick={() => void awaken()}>
              {busy ? "Awakening…" : reflection ? "Reveal my ability ↗" : "Surprise me ↗"}
            </button>
          </div>
        </>
      )}

      {step === "awakening" && awakening && (
        <div className="area-entry-awakening" aria-live="polite">
          <span className="mini-label">YOUR INNATE ABILITY · PRIVATE</span>
          <div className="area-entry-sigil">✳</div>
          <h2>{awakening.ability_name}</h2>
          <p>{awakening.ability_description}</p>
          <small>This belongs to you. It will not appear on your public profile.</small>
          <div className="area-entry-dice-stage">
            <button type="button" className={rolling ? "area-entry-die-button is-rolling" : "area-entry-die-button"} disabled={busy} onClick={() => void roll("manual")} aria-label="Roll the six-sided die yourself">
              <span className="area-entry-die-cube" aria-hidden="true"><span className="die-face die-front">⚀</span><span className="die-face die-back">⚅</span><span className="die-face die-right">⚁</span><span className="die-face die-left">⚄</span><span className="die-face die-top">⚃</span><span className="die-face die-bottom">⚂</span></span>
              <strong>{busy && rollChoice === "manual" ? "Rolling…" : "Tap the die"}</strong>
            </button>
            <div className="area-entry-dice-or">OR</div>
            <button type="button" className="btn secondary area-entry-auto-roll" disabled={busy} onClick={() => void roll("automatic")}>
              {busy && rollChoice === "automatic" ? "AREA is rolling…" : "Let AREA roll for me"}
            </button>
          </div>
          <p className="area-entry-dice-note">Both choices use the exact same fair server-side six-sided roll. The animation is only visual; tapping the die cannot change the result or improve your odds.</p>
        </div>
      )}

      {step === "reveal" && result && (
        <div className="area-entry-reveal" aria-live="polite">
          <span className="mini-label">THE DICE HAVE SPOKEN</span>
          {result.dice_face && <small className="area-entry-dice-result-note">{rollChoice === "manual" ? "Your tap set the roll in motion." : "AREA rolled for you."} The server result is final.</small>}
          {typeof result.dice_face === "number" && <div className="area-entry-die-result"><span aria-hidden="true">{dieGlyphs[result.dice_face] ?? result.dice_face}</span><small>SERVER ROLL / {result.dice_face}</small></div>}
          <span className="area-entry-class-label">{result.area_class.toUpperCase()} CLASS</span>
          <h2>{result.area_grade}</h2>
          <p>{classCopy[result.area_class]}</p>
          {result.area_class !== "slums" ? (
            <div className="area-entry-grant">
              <span>YOUR STARTING BALANCE</span>
              <strong>{fmt(result.starting_ac)} AC</strong>
            </div>
          ) : (
            <div className="area-entry-encounter">
              <span className="mini-label">A CHANCE ENCOUNTER</span>
              {result.encounter ? (
                <>
                  <h3>{result.encounter.title}</h3>
                  <p>{result.encounter.description}</p>
                  <strong>+{fmt(result.encounter.reward_ac)} AC</strong>
                </>
              ) : (
                <p>Your first encounter is waiting to be resolved. Return to this step or contact the AREA team.</p>
              )}
            </div>
          )}
          <p className="area-entry-private-note">Your ability remains private. Your class is your starting circumstance, not your ceiling.</p>
          <button className="btn primary" onClick={() => { router.push("/"); router.refresh(); }}>
            Enter the Street ↗
          </button>
        </div>
      )}

      {error && <p className="error area-entry-error" role="alert">{error}</p>}
    </section>
  );
}
