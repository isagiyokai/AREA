import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const wallet=await readFile(new URL("../src/components/ac-wallet-panel.tsx",import.meta.url),"utf8");
const helper=await readFile(new URL("../src/lib/wallet-transfer-request.ts",import.meta.url),"utf8");

test("AC gifts use a stable request ID across same-payload retries and call the idempotent RPC",()=>{
 assert.ok(wallet.includes("getOrCreateWalletTransferRequest(payload,giftRequestRef.current)"));
 assert.ok(wallet.includes('rpc("transfer_ac_idempotent"'));
 assert.ok(wallet.includes("p_request_id:request.requestId"));
 assert.ok(wallet.includes("clearWalletTransferRequest(request.fingerprint)"));
 assert.ok(wallet.includes("actions.fail(key,error,transferFailureMessage(error))"));
 assert.ok(helper.includes("window.sessionStorage"));
 assert.ok(helper.includes('crypto.subtle.digest("SHA-256"'));
 assert.ok(helper.includes("never names, amounts or notes"));
 assert.ok(helper.includes("MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000"));
});

test("wallet distinguishes a committed gift from a failed balance refresh",()=>{
 assert.ok(wallet.includes('actions.isBusy("wallet:gift")'));
 assert.ok(wallet.includes("Your gift was sent, but your wallet balance could not refresh."));
 assert.ok(wallet.includes('actions.states["wallet:gift"]'));
 assert.ok(!wallet.includes('rpc("transfer_ac"'));
 assert.ok(!wallet.includes("topupBusy"));
 assert.ok(!wallet.includes("setBusy(true)"));
});
