"use client";
export type WalletTransferPayload = { username: string; amount: number; note: string | null };
export type WalletTransferRequest = { fingerprint: string; requestId: string; createdAt: number };
type StoredRequest = WalletTransferRequest;
const STORAGE_KEY = "area.wallet.gift.requests";
const MAX_RECORDS = 32;
function getLocalStorage(): Storage | null { try { return window.localStorage; } catch { return null; } }
function readStoredRequests(storage: Storage): StoredRequest[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is StoredRequest =>
      !!item && typeof item.fingerprint === "string" &&
      typeof item.requestId === "string" && typeof item.createdAt === "number"
    );
  } catch { return []; }
}
async function fingerprintPayload(payload: WalletTransferPayload): Promise<string | null> {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify({
      username: payload.username.trim().toLowerCase(),
      amount: Math.trunc(payload.amount),
      note: payload.note?.trim() || null,
    }));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}
/** Reuses one request ID for the same gift across retries, reloads and tabs.
 * Browser storage contains only a SHA-256 fingerprint and UUID, never names,
 * amounts or notes. The record is cleared only after the server confirms success. */
export async function getOrCreateWalletTransferRequest(
  payload: WalletTransferPayload,
  previous: WalletTransferRequest | null
): Promise<WalletTransferRequest> {
  const fingerprint = await fingerprintPayload(payload);
  const key = fingerprint ?? "memory:" + JSON.stringify(payload);
  const storage = fingerprint ? getLocalStorage() : null;

  if (storage) {
    const records = readStoredRequests(storage);
    const existing = records.find(item => item.fingerprint === key);
    if (existing) return existing;

    // No stored record means a prior successful action may have cleared it;
    // do not reuse a stale in-memory ID after that confirmation.
    const created = { fingerprint: key, requestId: globalThis.crypto.randomUUID(), createdAt: Date.now() };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify([...records, created].slice(-MAX_RECORDS)));
      return created;
    } catch {
      if (previous?.fingerprint === key) return previous;
      return created;
    }
  }

  if (previous?.fingerprint === key) return previous;
  return { fingerprint: key, requestId: globalThis.crypto.randomUUID(), createdAt: Date.now() };
}
export function clearWalletTransferRequest(fingerprint: string): void {
  const storage = getLocalStorage();
  if (!storage) return;
  const remaining = readStoredRequests(storage).filter(item => item.fingerprint !== fingerprint);
  try {
    if (remaining.length) storage.setItem(STORAGE_KEY, JSON.stringify(remaining));
    else storage.removeItem(STORAGE_KEY);
  } catch { /* server idempotency remains authoritative */ }
}
