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
    prompt: "When something changes without warning, you usually…",
    options: [
      ["move", "Move first"],
      ["observe", "Watch for a moment"],
      ["pattern", "Look for the pattern"],
    ],
  },
  {
    key: "q2" as const,
    prompt: "When a group gets stuck, you tend to…",
    options: [
      ["lead", "Take the lead"],
      ["connect", "Bring people together"],
      ["route", "Find another route"],
    ],
  },
  {
    key: "q3" as const,
    prompt: "When something matters to you, your first instinct is to…",
    options: [
      ["protect", "Protect it"],
      ["understand", "Understand it"],
      ["rebuild", "Build around it"],
    ],
  },
];

const reflections = [
  ["will", "My will"],
  ["knowledge", "What I know"],
  ["people", "The people I trust"],
  ["change", "My ability to change"],
] as const;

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

  async function roll() {
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await createClient().rpc("roll_area_entry_class");
      if (rpcError) throw rpcError;
      setResult(data as RollResult);
      setStep("reveal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The dice could not be rolled. Try again.");
    } finally {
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
          <p className="area-entry-intro">No right answers. Answer only what you want. Skipping questions never changes your class roll.</p>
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
          <p className="area-entry-intro">Choose the answer that feels closest, or skip for a random ability. Your class roll stays independent.</p>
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
          <button className="btn primary" disabled={busy} onClick={() => void roll()}>
            {busy ? "The dice are moving…" : "Roll for my starting class ↗"}
          </button>
        </div>
      )}

      {step === "reveal" && result && (
        <div className="area-entry-reveal" aria-live="polite">
          <span className="mini-label">THE DICE HAVE SPOKEN</span>
          {typeof result.dice_face === "number" && <div className="area-entry-die">{result.dice_face}</div>}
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
