"use client";
import { useEffect,useRef,useState } from "react";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionRegistry } from "@/lib/use-area-action-state";
import { clearWalletTransferRequest, getOrCreateWalletTransferRequest, type WalletTransferRequest } from "@/lib/wallet-transfer-request";
import { createClient } from "@/lib/supabase/client";

type LedgerItem={id:string;amount_ac:number;transaction_type:string;note:string|null;created_at:string;direction:"in"|"out";counterparty:string;payment_reference?:string|null;payment_amount_ngn?:number|null;payment_order_type?:string|null};
type Wallet={balance_ac:number;history:LedgerItem[]};
type Package={package_key:string;name:string;amount_ngn:number;base_ac:number;bonus_ac:number;sort_order:number};
function transferFailureMessage(error:unknown){
 const message=error instanceof Error?error.message:"";
 if(message.includes("Not enough AC."))return "Your wallet does not have enough AC for this gift.";
 if(message.includes("That citizen could not be found."))return "We could not find that username. Check it and try again.";
 if(message.includes("You cannot send AC to yourself."))return "You cannot send AC to yourself.";
 if(message.includes("Enter an AC amount"))return "Enter an amount between 1 and 1,000,000,000 AC.";
 if(message.includes("already been used for different details"))return "This saved transfer request no longer matches these details. Review the gift and try again.";
 return "Could not confirm this gift. Retry the same details in this browser; if browser storage is unavailable or you switch devices, check wallet history before sending again.";
}
const fmt=(n:number)=>new Intl.NumberFormat("en-NG").format(n);
export default function AcWalletPanel({initialWallet,paymentsEnabled,compact=false}:{initialWallet:Wallet|null;paymentsEnabled:boolean;compact?:boolean}){
 const [wallet,setWallet]=useState<Wallet|null>(initialWallet),[loading,setLoading]=useState(!initialWallet),[acPerNgn,setAcPerNgn]=useState(0),[packages,setPackages]=useState<Package[]>([]),[username,setUsername]=useState(""),[amount,setAmount]=useState(""),[note,setNote]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[rateError,setRateError]=useState(""),[packagesError,setPackagesError]=useState(""),[packagesLoaded,setPackagesLoaded]=useState(false),[confirmGift,setConfirmGift]=useState(false),[historyFilter,setHistoryFilter]=useState<"all"|"in"|"out">("all");
 const actions=useAreaActionRegistry();const giftRequestRef=useRef<WalletTransferRequest|null>(null);
 async function refresh(){const sb=createClient();const {data,error}=await sb.rpc("get_my_ac_wallet");if(error)throw error;setWallet(data as Wallet);setLoading(false);}
 useEffect(()=>{
  const sb=createClient();
  void sb.rpc("track_area_economy_event",{p_event_name:"wallet_view"}).then(()=>undefined);
  void sb.from("area_economy_settings").select("setting_value").eq("setting_key","ac_per_ngn").maybeSingle().then(({data,error:loadError})=>{if(loadError){setRateError("The AC/NGN reference rate could not be verified. Naira equivalents are hidden.");setAcPerNgn(0);return;}setRateError("");setAcPerNgn(Number(data?.setting_value)||0);},()=>{setRateError("The AC/NGN reference rate could not be verified. Naira equivalents are hidden.");setAcPerNgn(0);});
  if(!compact){
   setPackagesLoaded(false);setPackagesError("");
   void sb.from("area_ac_packages").select("package_key,name,amount_ngn,base_ac,bonus_ac,sort_order").eq("active",true).order("sort_order").then(packageResult=>{
    if(packageResult.error){setPackages([]);setPackagesError("AC packages could not be loaded. Refresh before starting a checkout.");setPackagesLoaded(true);return;}
    const loadedPackages=(packageResult.data??[]) as Package[];setPackages(loadedPackages);setPackagesLoaded(true);void Promise.all(loadedPackages.map(item=>sb.rpc("track_area_economy_event",{p_event_name:"package_impression",p_object_key:item.package_key}))).then(()=>undefined);
   },()=>{setPackages([]);setPackagesError("AC packages could not be loaded. Refresh before starting a checkout.");setPackagesLoaded(true);});
  }
  const paymentStatus=new URLSearchParams(window.location.search).get("payment");
  if(paymentStatus==="success"){setMessage("Payment verified. Your AC has been credited.");void refresh().catch(()=>setError("Payment was verified, but your wallet balance could not refresh. Reopen your wallet; do not pay again."));}
  if(paymentStatus==="verify_failed")setError("AREA could not verify the payment yet. Do not pay again immediately; refresh your wallet or contact support if the debit remains.");
  if(!initialWallet)void refresh().catch(()=>{setError("Wallet balance could not be verified. Refresh before sending AC.");setLoading(false);});
 },[compact,initialWallet]);
 async function buy(packageKey:string){
  const key="wallet:topup";if(!actions.begin(key,"Opening secure checkout…"))return;
  const analyticsClient=createClient();void analyticsClient.rpc("track_area_economy_event",{p_event_name:"package_checkout_click",p_object_key:packageKey}).then(()=>undefined);
  setError("");setMessage("");
  try{
   const response=await fetch("/api/payments/paystack/initialize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({package_key:packageKey})});
   const result=(await response.json()) as {authorization_url?:string};
   if(!response.ok||!result.authorization_url)throw new Error("Checkout initialization failed.");
   actions.succeed(key,"Opening secure checkout…");window.location.assign(result.authorization_url);
  }catch(error){actions.fail(key,error,"Could not start checkout. No payment was taken. Check your wallet before trying again.");}
 }
 async function send(){
  if(!wallet||Number(amount)<1||Number(amount)>wallet.balance_ac){setError("Enter an amount within your available AC balance.");setConfirmGift(false);return;}
  const key="wallet:gift";if(!actions.begin(key,"Sending your AC gift…"))return;
  setError("");setMessage("");
  const payload={username:username.trim().replace(/^@/,"").toLowerCase(),amount:Number(amount),note:note.trim()||null};
  try{
   const request=await getOrCreateWalletTransferRequest(payload,giftRequestRef.current);giftRequestRef.current=request;
   const sb=createClient();void sb.rpc("track_area_economy_event",{p_event_name:"gift_transfer_attempt"}).then(()=>undefined);
   const {data,error}=await sb.rpc("transfer_ac_idempotent",{p_recipient_username:payload.username,p_amount:payload.amount,p_note:payload.note,p_request_id:request.requestId});
   if(error)throw error;if(!data)throw new Error("Transfer response could not be confirmed.");
   const result=data as {transaction_id:string;balance_ac:number;amount_ac:number;recipient_username:string};
   clearWalletTransferRequest(request.fingerprint);giftRequestRef.current=null;
   setUsername("");setAmount("");setNote("");setConfirmGift(false);
   actions.succeed(key,"Sent "+fmt(result.amount_ac)+" AC to @"+result.recipient_username+".");
   try{await refresh();}catch{setError("Your gift was sent, but your wallet balance could not refresh. Reopen your wallet to verify it; do not send it again.");}
  }catch(error){actions.fail(key,error,transferFailureMessage(error));}
 }
  const visibleHistory= const visibleHistory=(wallet?.history??[]).filter(item=>historyFilter==="all"||item.direction===historyFilter);
 return <div className={compact?"wallet-layout wallet-compact":"wallet-layout"}>
  <section className="wallet-balance"><span className="mini-label">YOUR AVAILABLE BALANCE</span><div className="wallet-amount">{loading?"…":fmt(wallet?.balance_ac??0)} <small>AC</small></div><p>AREA currency · kept inside the society</p>{acPerNgn>0&&<small>≈ ₦{fmt((wallet?.balance_ac??0)/acPerNgn)} reference value · not cash value</small>}<div className="wallet-balance-foot"><span>NO CASH VALUE YET</span><span>WALLET / 001</span></div></section>
  {!compact&&<>
  <section className="wallet-topup"><div className="wallet-section-head"><div><span className="mini-label">ADD TO YOUR WALLET</span><h2>Buy AREA Credits</h2></div><span className="wallet-index">02 / TOP UP</span></div><p>{acPerNgn>0?"₦1 maps to "+fmt(acPerNgn)+" AC at the current reference rate.":"The current AC/NGN reference rate is unavailable; Naira equivalents are hidden."} Larger packages include a clearly listed bonus. No subscription and no automatic renewal.</p>{rateError&&<small className="wallet-payment-note" role="status">{rateError}</small>}{packagesError?<p className="error" role="alert">{packagesError}</p>:!packagesLoaded?<p className="notice">Loading AC packages…</p>:!packages.length?<p className="notice">No AC packages are configured yet.</p>:<div className="wallet-package-grid">{packages.map(item=><article className="wallet-package" key={item.package_key}><span className="mini-label">{item.name.toUpperCase()}</span><strong>₦{fmt(item.amount_ngn)}</strong><b>{fmt(item.base_ac+item.bonus_ac)} AC</b><small>{fmt(item.base_ac)} base AC{item.bonus_ac>0? ` + ${fmt(item.bonus_ac)} bonus`:""}</small>{item.bonus_ac>0&&<small className="wallet-package-bonus">{Math.round(item.bonus_ac/item.base_ac*100)}% package bonus</small>}<button className="btn primary" disabled={!paymentsEnabled||actions.isBusy("wallet:topup")} aria-busy={actions.isBusy("wallet:topup")} onClick={()=>void buy(item.package_key)}>{actions.isBusy("wallet:topup")?"Opening…":paymentsEnabled?"Buy AC ↗":"Checkout not connected"}</button></article>)}</div>}{actions.states["wallet:topup"]&&<AreaActionFeedback state={actions.states["wallet:topup"]} />}{!paymentsEnabled&&<small className="wallet-payment-note">Payment checkout is built but not activated. It will open after the server payment keys and webhook are configured.</small>}</section>
  <section className="wallet-transfer"><div className="wallet-section-head"><div><span className="mini-label">MOVE AC</span><h2>Send a citizen a gift</h2></div><span className="wallet-index">03 / TRANSFER</span></div>
   <label>Citizen username<input value={username} disabled={actions.isBusy("wallet:gift")} onChange={e=>{actions.reset("wallet:gift");setUsername(e.target.value);setConfirmGift(false);}} placeholder="@username" maxLength={25} autoComplete="off"/></label>
   <label>Amount in AC<input value={amount} disabled={actions.isBusy("wallet:gift")} onChange={e=>{actions.reset("wallet:gift");setAmount(e.target.value.replace(/[^0-9]/g,""));setConfirmGift(false);}} inputMode="numeric" placeholder="e.g. 25000"/></label>{acPerNgn>0&&Number(amount)>0&&<small>≈ ₦{fmt(Number(amount)/acPerNgn)} reference value</small>}{Number(amount)>(wallet?.balance_ac??0)&&Number(amount)>0&&<small className="error" role="alert">This is above your available balance of {fmt(wallet?.balance_ac??0)} AC.</small>}
   <label>Note <span className="wallet-optional">OPTIONAL</span><input value={note} disabled={actions.isBusy("wallet:gift")} onChange={e=>{actions.reset("wallet:gift");setNote(e.target.value);setConfirmGift(false);}} placeholder="What's it for?" maxLength={120}/></label>
   <div className="wallet-gift-review"><div className="wallet-gift-available"><span>AVAILABLE NOW</span><strong>{loading?"Checking…":fmt(wallet?.balance_ac??0)+" AC"}</strong></div><button className="btn primary" disabled={actions.isBusy("wallet:gift")||loading||!wallet||confirmGift||!username.trim()||!amount||Number(amount)<1||Number(amount)>(wallet?.balance_ac??0)} onClick={()=>setConfirmGift(true)}>{actions.isBusy("wallet:gift")?"Sending…":"Review gift ↗"}</button>{confirmGift&&<div className="inline-confirmation" role="group" aria-label="Confirm AC gift"><strong>Confirm this transfer</strong><p>You are sending <b>{fmt(Number(amount))} AC</b> to <b>@{username.trim().replace(/^@/,"")}</b>. This transfer will be recorded in your wallet history and cannot be reversed from this screen.</p><div className="inline-confirmation-actions"><button type="button" className="btn" onClick={()=>setConfirmGift(false)} disabled={actions.isBusy("wallet:gift")}>Go back</button><button type="button" className="btn primary" onClick={()=>void send()} disabled={actions.isBusy("wallet:gift")}>{actions.isBusy("wallet:gift")?"Sending…":"Send gift"}</button></div></div>}</div>
   {actions.states["wallet:gift"]&&<AreaActionFeedback state={actions.states["wallet:gift"]} />}{message&&<p className="wallet-success" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
  </section>
  </>}
  <section className="wallet-history"><div className="wallet-section-head"><div><span className="mini-label">MONEY MOVES</span><h2>Recent transactions</h2></div><div className="wallet-history-filters" role="group" aria-label="Filter transactions">{(["all","in","out"] as const).map(filter=><button type="button" key={filter} className={historyFilter===filter?"active":""} aria-pressed={historyFilter===filter} onClick={()=>setHistoryFilter(filter)}>{filter==="all"?"All":filter==="in"?"Received":"Sent"}</button>)}</div></div>
   {!wallet?.history?.length?<p className="notice">Nothing has moved yet. Your AC activity will appear here.</p>:<div className="wallet-ledger">{visibleHistory.map(item=><article className="wallet-ledger-row" key={item.id}><div><strong>{item.transaction_type==="gift"?(item.direction==="in"?"Gift received":"Gift sent"):item.transaction_type.replaceAll("_"," ")}</strong><small>{item.direction==="in"?"From":"To"} {item.counterparty}{item.note?" · "+item.note:""}</small>{item.payment_reference&&<small>Receipt: {item.payment_reference} · Paid ₦{fmt(item.payment_amount_ngn??0)}</small>}<time>{new Date(item.created_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"})}</time></div><b className={item.direction==="in"?"credit":"debit"}>{item.direction==="in"?"+":"−"}{fmt(item.amount_ac)} AC{acPerNgn>0&&<small>≈ ₦{fmt(item.amount_ac/acPerNgn)}</small>}</b></article>)}</div>}{(wallet?.history?.length??0)>0&&!visibleHistory.length&&<p className="notice">No {historyFilter==="in"?"received": "sent"} transactions in this history yet.</p>}
  </section>
  {!compact&&<p className="wallet-footnote">AC is an internal AREA currency. Naira figures are reference equivalents only, not redeemable cash value. Purchased AC, package bonuses and earned rewards are recorded as separate ledger entries. No cash-out is available.</p>}
 </div>;
}
