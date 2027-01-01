import type { AreaActionState } from "@/lib/use-area-action-state";

export default function AreaActionFeedback({ state, className = "" }: { state: AreaActionState; className?: string }) {
  if (state.status === "idle" || !state.message) return null;
  const tone = state.status === "error" ? "error" : state.status === "success" ? "success" : "notice";
  return <p className={`area-action-feedback ${tone} ${className}`.trim()}
    role={state.status === "error" ? "alert" : "status"}
    aria-live={state.status === "error" ? "assertive" : "polite"}
    aria-atomic="true">{state.message}</p>;
}
