import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const wallet=await readFile(new URL("../src/components/ac-wallet-panel.tsx",import.meta.url),"utf8");
const helper=await readFile(new URL("../src/lib/wallet-transfer-request.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../supabase/migrations/20270101235609_area_ac_transfer_idempotency.sql",import.meta.url),"utf8");

test("AC gifts use a stable request ID across same-payload retries and call the idempotent RPC",()=>{
 assert.ok(wallet.includes("getOrCreateWalletTransferRequest(payload,giftRequestRef.current)"));
 assert.ok(wallet.includes('rpc("transfer_ac_idempotent"'));
 assert.ok(wallet.includes("p_request_id:request.requestId"));
 assert.ok(wallet.includes("clearWalletTransferRequest(request.fingerprint)"));
 assert.ok(wallet.includes("actions.fail(key,error,transferFailureMessage(error))"));
 assert.ok(helper.includes("window.localStorage"));
 assert.ok(helper.includes('crypto.subtle.digest("SHA-256"'));
 assert.ok(helper.includes("never names,"));
 assert.ok(helper.includes("amounts or notes"));
 assert.ok(helper.includes("MAX_RECORDS = 32"));
});

test("database transfer idempotency is private, unique per sender, and backward compatible",()=>{
 assert.ok(migration.includes("add column if not exists request_id uuid"));
 assert.ok(migration.includes("create unique index if not exists ac_ledger_sender_request_id_uidx"));
 assert.ok(migration.includes("create or replace function public.transfer_ac_idempotent"));
 assert.ok(migration.includes("set search_path = ''"));
 assert.ok(migration.includes("revoke all on function public.transfer_ac_idempotent(text, bigint, text, uuid) from public, anon"));
 assert.ok(migration.includes("grant execute on function public.transfer_ac_idempotent(text, bigint, text, uuid) to authenticated"));
 assert.ok(migration.includes("request_payload is distinct from v_request_payload"));
 assert.ok(migration.includes("return public.transfer_ac_idempotent(p_recipient_username, p_amount, p_note, null)"));
});

test("wallet distinguishes a committed gift from a failed balance refresh",()=>{
 assert.ok(wallet.includes('actions.isBusy("wallet:gift")'));
 assert.ok(wallet.includes("Your gift was sent, but your wallet balance could not refresh."));
 assert.ok(wallet.includes('actions.states["wallet:gift"]'));
 assert.ok(!wallet.includes('rpc("transfer_ac"'));
 assert.ok(!wallet.includes("topupBusy"));
 assert.ok(!wallet.includes("setBusy(true)"));
});
