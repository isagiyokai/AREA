"use client";

import { useCallback, useState } from "react";

export type AreaActionStatus = "idle" | "pending" | "success" | "error";
export type AreaActionState = { status: AreaActionStatus; message: string };
const idleState: AreaActionState = { status: "idle", message: "" };

export function useAreaActionState() {
  const [state, setState] = useState<AreaActionState>(idleState);
  const begin = useCallback((message = "Working…") => setState({ status: "pending", message }), []);
  const succeed = useCallback((message: string) => setState({ status: "success", message }), []);
  // Provider and database errors can reveal schema, policy, or infrastructure details.
  // Keep diagnostics in trusted logs; show citizens only the safe action-specific fallback.
  const fail = useCallback((_error: unknown, fallback: string) => {
    setState({ status: "error", message: fallback });
  }, []);
  const reset = useCallback(() => setState(idleState), []);
  return { state, begin, succeed, fail, reset, busy: state.status === "pending" };
}
