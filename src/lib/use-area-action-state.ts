"use client";

import { useCallback, useRef, useState } from "react";

export type AreaActionStatus = "idle" | "pending" | "success" | "error";
export type AreaActionState = { status: AreaActionStatus; message: string };
const idleState: AreaActionState = { status: "idle", message: "" };

export function useAreaActionState() {
  const [state, setState] = useState<AreaActionState>(idleState);
  const inFlight = useRef(false);
  const begin = useCallback((message = "Working…") => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setState({ status: "pending", message });
    return true;
  }, []);
  const succeed = useCallback((message: string) => {
    inFlight.current = false;
    setState({ status: "success", message });
  }, []);
  // Provider and database errors can reveal schema, policy, or infrastructure details.
  // Keep diagnostics in trusted logs; show citizens only the safe action-specific fallback.
  const fail = useCallback((_error: unknown, fallback: string) => {
    inFlight.current = false;
    setState({ status: "error", message: fallback });
  }, []);
  const reset = useCallback(() => {
    if (inFlight.current) return;
    setState(idleState);
  }, []);
  return { state, begin, succeed, fail, reset, busy: state.status === "pending" };
}

/**
 * A component often owns many independent actions (RSVPs, territory members,
 * court cases). A single busy boolean causes unrelated actions to overwrite
 * one another. This registry locks each action key independently and exposes
 * the latest feedback for a shared live region.
 */
export function useAreaActionRegistry() {
  const [states, setStates] = useState<Record<string, AreaActionState>>({});
  const [latest, setLatest] = useState<AreaActionState>(idleState);
  const inFlight = useRef(new Set<string>());

  const begin = useCallback((key: string, message = "Working…") => {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    const next = { status: "pending" as const, message };
    setStates(previous => ({ ...previous, [key]: next }));
    setLatest(next);
    return true;
  }, []);

  const succeed = useCallback((key: string, message: string) => {
    if (!inFlight.current.has(key)) return;
    inFlight.current.delete(key);
    const next = { status: "success" as const, message };
    setStates(previous => ({ ...previous, [key]: next }));
    setLatest(next);
  }, []);

  // Never surface raw Supabase/provider errors to citizens.
  const fail = useCallback((key: string, _error: unknown, fallback: string) => {
    inFlight.current.delete(key);
    const next = { status: "error" as const, message: fallback };
    setStates(previous => ({ ...previous, [key]: next }));
    setLatest(next);
  }, []);

  const cancel = useCallback((key: string) => {
    inFlight.current.delete(key);
    setStates(previous => ({ ...previous, [key]: idleState }));
    setLatest(idleState);
  }, []);

  const reset = useCallback((key: string) => {
    if (inFlight.current.has(key)) return;
    setStates(previous => ({ ...previous, [key]: idleState }));
    setLatest(idleState);
  }, []);

  const isBusy = useCallback((key: string) => inFlight.current.has(key), []);

  return { states, latest, begin, succeed, fail, cancel, reset, isBusy };
}
