"use client";
export type WalletTransferPayload = { username: string; amount: number; note: string | null };
export type WalletTransferRequest = { fingerprint: string; requestId: string; createdAt: number };
type StoredRequest = WalletTransferRequest;
const STORAGE_KEY = "area.wallet.gift.requests";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RECORDS = 8;
function getSessionStorage(): Storage | null { try { return window.sessionStorage; } catch { return null; } }
function readStoredRequests(storage: Storage): StoredRequest[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is StoredRequest => !!item && typeof item.fingerprint === "string" && typeof item.requestId === "string" && typeof item.createdAt === "number");
  } catch { return []; }
}
async function fingerprintPayload(payload: WalletTransferPayload): Promise<string | null> {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify({username:payload.username.trim().toLowerCase(),amount:Math.trunc(payload.amount),note:payload.note?.trim()||null}));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}
/** Reuses one request ID for the same gift across retries and reloads in this tab. Storage contains only a SHA-256 fingerprint and UUID, never names, amounts or notes. */
export async function getOrCreateWalletTransferRequest(payload:WalletTransferPayload,previous:WalletTransferRequest|null):Promise<WalletTransferRequest>{
 const fingerprint=await fingerprintPayload(payload),key=fingerprint??"memory:"+JSON.stringify(payload),now=Date.now();
 if(previous?.fingerprint===key&&now-previous.createdAt<MAX_AGE_MS)return previous;
 const storage=fingerprint?getSessionStorage():null;
 if(storage){
  const records=readStoredRequests(storage).filter(item=>now-item.createdAt<MAX_AGE_MS),existing=records.find(item=>item.fingerprint===key);
  if(existing){try{storage.setItem(STORAGE_KEY,JSON.stringify(records));}catch{}return existing;}
  const created={fingerprint:key,requestId:globalThis.crypto.randomUUID(),createdAt:now};
  try{storage.setItem(STORAGE_KEY,JSON.stringify([...records,created].slice(-MAX_RECORDS)));}catch{}
  return created;
 }
 return {fingerprint:key,requestId:globalThis.crypto.randomUUID(),createdAt:now};
}
export function clearWalletTransferRequest(fingerprint:string):void{
 const storage=getSessionStorage();if(!storage)return;
 const remaining=readStoredRequests(storage).filter(item=>item.fingerprint!==fingerprint);
 try{if(remaining.length)storage.setItem(STORAGE_KEY,JSON.stringify(remaining));else storage.removeItem(STORAGE_KEY);}catch{}
}
