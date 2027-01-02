"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionRegistry } from "@/lib/use-area-action-state";
import { createClient } from "@/lib/supabase/client";
type Item={id:string;slug:string;name:string;description:string;category:string;price_ac:number};
type Owned={item_id:string;equipped:boolean};
type Benefits={area_class:string;area_grade:string|null;base_discount_bps:number;grade_bonus_bps:number;discount_bps:number;discount_percent:number};
function marketPurchaseFailureMessage(error:unknown){
 const message=error instanceof Error?error.message:"";
 if(message.includes("Not enough AC."))return "Your wallet does not have enough AC for this item.";
 if(message.includes("already own"))return "This item is already owned. Refresh your inventory before trying again.";
 return "Could not confirm this purchase. Check your inventory and wallet before trying again.";
}
const fmt=(n:number)=>new Intl.NumberFormat("en-NG").format(n);
const fmtNairaReference=(n:number)=>new Intl.NumberFormat("en-NG",{minimumFractionDigits:n>0&&n<1?2:0,maximumFractionDigits:2}).format(n);
const categoryLabel:Record<string,string>={profile_frame:"PROFILE FRAME",profile_stamp:"STREET STAMP",nameplate:"NAMEPLATE",profile_backdrop:"PROFILE BACKDROP"};
export default function AreaMarket({userId}:{userId:string|null}){
 const [items,setItems]=useState<Item[]>([]),[owned,setOwned]=useState<Owned[]>([]),[loading,setLoading]=useState(true),[acPerNgn,setAcPerNgn]=useState(0),[rateError,setRateError]=useState(""),[benefits,setBenefits]=useState<Benefits|null>(null),[loadError,setLoadError]=useState(""),[pendingPurchase,setPendingPurchase]=useState<string|null>(null),[activeCategory,setActiveCategory]=useState("all"),[inventoryFilter,setInventoryFilter]=useState<"all"|"owned"|"equipped"|"available">("all"),[walletBalance,setWalletBalance]=useState<number|null>(null);
 const actions=useAreaActionRegistry();
 async function refresh(){const sb=createClient();setLoading(true);setLoadError("");try{const [{data:catalog,error:catalogError},{data:inventory,error:inventoryError},{data:rate,error:rateError},{data:memberBenefits,error:benefitsError},{data:wallet,error:walletError}] = await Promise.all([
  sb.from("area_market_items").select("id,slug,name,description,category,price_ac").eq("active",true).order("price_ac",{ascending:true}),
  userId?sb.from("citizen_inventory").select("item_id,equipped").eq("user_id",userId):Promise.resolve({data:[] as Owned[],error:null}),
  sb.from("area_economy_settings").select("setting_value").eq("setting_key","ac_per_ngn").maybeSingle(),
  userId?sb.rpc("get_market_member_benefits"):Promise.resolve({data:null,error:null}),
  userId?sb.rpc("get_my_ac_wallet"):Promise.resolve({data:null,error:null})
 ]);if(catalogError)throw catalogError;if(inventoryError)throw inventoryError;if(benefitsError)throw benefitsError;if(walletError)throw walletError;if(rateError){setRateError("The AC/NGN reference rate is unavailable; prices are shown in AC only.");setAcPerNgn(0);}else{setRateError("");setAcPerNgn(Number(rate?.setting_value)||0);}setItems((catalog??[]) as Item[]);setOwned((inventory??[]) as Owned[]);setBenefits((memberBenefits??null) as Benefits|null);setWalletBalance(wallet?.balance_ac===undefined||wallet?.balance_ac===null?null:Number(wallet.balance_ac));}catch{const safeMessage="Market data could not be verified. Refresh before buying or equipping.";setLoadError(safeMessage);throw new Error(safeMessage);}finally{setLoading(false);}}
 useEffect(()=>{void refresh().catch(()=>undefined);},[userId]);
 const categories=Array.from(new Set(items.map(item=>item.category))).sort();
 const visibleItems=items.filter(item=>{
  const possession=owned.find(entry=>entry.item_id===item.id);
  const categoryMatch=activeCategory==="all"||item.category===activeCategory;
  const inventoryMatch=inventoryFilter==="all"||(inventoryFilter==="owned"&&!!possession)||(inventoryFilter==="equipped"&&!!possession?.equipped)||(inventoryFilter==="available"&&!possession);
  return categoryMatch&&inventoryMatch;
 });
 const memberPrice=(price:number)=>Math.max(0,Math.floor(price*(10000-(benefits?.discount_bps??0))/10000));
 async function buy(item:Item){
  if(!userId){window.location.href="/login";return;}
  const key="market:purchase:"+item.id;if(!actions.begin(key,"Purchasing this item…"))return;
  const sb=createClient();
  try{
   const {data,error}=await sb.rpc("purchase_market_item",{p_item_id:item.id});
   if(error)throw error;
   const result=data as {item_name:string;amount_ac:number;discount_ac:number};
   setPendingPurchase(null);
   actions.succeed(key,result.item_name+" added to your inventory for "+fmt(result.amount_ac)+" AC"+(result.discount_ac?" — you saved "+fmt(result.discount_ac)+" AC.":"."));
   void refresh().catch(()=>setLoadError("Purchase confirmed, but your inventory could not refresh. Reopen the market to verify it."));
  }catch(error){
   const {data:existing,error:readError}=await sb.from("citizen_inventory").select("item_id,equipped").eq("user_id",userId).eq("item_id",item.id).maybeSingle();
   if(!readError&&existing?.item_id){
    setOwned(current=>current.some(entry=>entry.item_id===item.id)?current:[...current,{item_id:item.id,equipped:existing.equipped}]);
    setPendingPurchase(null);
    actions.succeed(key,"This item is already in your inventory. No second purchase was made.");
    void refresh().catch(()=>setLoadError("Your inventory could not refresh. Reopen the market to verify the purchase."));
    return;
   }
   actions.fail(key,error,marketPurchaseFailureMessage(error));
  }
 }
 async function equip(item:Item){
  if(!userId)return;
  const key="market:equip:"+item.id;if(!actions.begin(key,"Updating your equipment…"))return;
  const sb=createClient();
  try{
   const {error}=await sb.rpc("equip_market_item",{p_item_id:item.id});if(error)throw error;
   actions.succeed(key,item.name+" equipped.");
   void refresh().catch(()=>setLoadError("Your equipment change was saved, but market state could not refresh. Reopen the market to verify it."));
  }catch(error){
   const {data:existing,error:readError}=await sb.from("citizen_inventory").select("item_id,equipped").eq("user_id",userId).eq("item_id",item.id).maybeSingle();
   if(!readError&&existing?.equipped){
    actions.succeed(key,item.name+" is equipped.");
    void refresh().catch(()=>setLoadError("Your equipment change was saved, but market state could not refresh."));
    return;
   }
   actions.fail(key,error,"Could not equip this item. Refresh your inventory before trying again.");
  }
 }
  return <div className="market-layout"><div className="market-intro-row"><p>Cosmetics and personal marks for your place in AREA. Your first mark starts at 5 AC; every item is yours permanently once purchased.</p><div className="market-wallet-shortcut">{userId&&walletBalance!==null&&<span aria-label={"Available wallet balance: "+fmt(walletBalance)+" AC"}><small>AVAILABLE</small><strong>{fmt(walletBalance)} AC</strong></span>}<Link className="btn" href={userId?"/wallet":"/login"}>{userId?"Open AC wallet ↗":"Sign in to buy"}</Link></div></div>
 {benefits&&<section className="market-member-benefit"><div><span className="mini-label">YOUR CLASS ADVANTAGE</span><strong>{benefits.discount_percent}% member pricing</strong><p>{benefits.area_class.toUpperCase()} baseline {benefits.base_discount_bps/100}%{benefits.grade_bonus_bps>0?" + "+benefits.grade_bonus_bps/100+"% earned through grade progression":""} · {benefits.area_grade??"Unranked"}</p></div><span>Better position. Better buying power.</span></section>}
 {loadError&&<p className="error" role="alert">{loadError} <button type="button" className="text-action" onClick={()=>void refresh().catch(()=>undefined)}>Retry</button></p>}{rateError&&<p className="notice" role="status">{rateError}</p>}
 {loading?<p className="notice">Opening the market…</p>:loadError?<p className="notice">Market shelves are unavailable until your catalogue and inventory can be verified.</p>:!items.length?<p className="notice">The shelves are empty for now.</p>:<><nav className="market-category-filter" aria-label="Filter market items"><button type="button" className={activeCategory==="all"?"active":""} aria-pressed={activeCategory==="all"} onClick={()=>setActiveCategory("all")}>Everything <small>{items.length}</small></button>{categories.map(category=><button type="button" key={category} className={activeCategory===category?"active":""} aria-pressed={activeCategory===category} onClick={()=>setActiveCategory(category)}>{categoryLabel[category]||category} <small>{items.filter(item=>item.category===category).length}</small></button>)}</nav><nav className="market-inventory-filter" aria-label="Filter market by ownership"><span>YOUR INVENTORY</span>{([{key:"all",label:"All items"},{key:"owned",label:"Owned"},{key:"equipped",label:"Equipped"},{key:"available",label:"Not owned"}] as const).map(filter=><button type="button" key={filter.key} className={inventoryFilter===filter.key?"active":""} aria-pressed={inventoryFilter===filter.key} onClick={()=>setInventoryFilter(filter.key)}>{filter.label}{filter.key==="owned"&&<small>{owned.length}</small>}{filter.key==="equipped"&&<small>{owned.filter(entry=>entry.equipped).length}</small>}</button>)}</nav>{!visibleItems.length?<p className="notice">{inventoryFilter==="owned"?"You have not bought any items yet.":inventoryFilter==="equipped"?"Nothing is equipped at the moment.":inventoryFilter==="available"?"You already own everything in this section.":"Nothing in this section yet."}</p>:<div className="market-grid">{visibleItems.map(item=>{const possession=owned.find(x=>x.item_id===item.id);const price=memberPrice(item.price_ac);const saved=item.price_ac-price;return <article className={"market-item "+item.category+" market-"+item.slug} key={item.id}><div className="market-item-art"><span>{categoryLabel[item.category]||"AREA ITEM"}</span>{item.price_ac<=1000&&<small className="market-starter-tag">FIRST MARK / OPEN ACCESS</small>}<strong>{item.name}</strong><b>AREA / GOODS</b></div><div className="market-item-copy"><span className="mini-label">{categoryLabel[item.category]||item.category}</span><h2>{item.name}</h2><p>{item.description}</p><div className="market-item-buy"><strong>{fmt(price)} <small>AC</small>{saved>0&&<small className="market-member-saving">−{fmt(saved)} AC class advantage</small>}{acPerNgn>0&&<small className="market-naira-reference">≈ ₦{fmtNairaReference(price/acPerNgn)} reference</small>}{saved>0&&<small className="market-list-price">List price {fmt(item.price_ac)} AC</small>}</strong>{possession?<button className="btn" disabled={actions.isBusy("market:equip:"+item.id)||possession.equipped} onClick={()=>void equip(item)}>{possession.equipped?"Equipped ✓":"Equip"}</button>:<>{pendingPurchase===item.id?<div className="inline-confirmation market-purchase-confirm" role="group" aria-label={"Confirm purchase of "+item.name}><strong>Confirm purchase</strong><p><b>{fmt(price)} AC</b> will be deducted from your wallet for {item.name}.{saved>0?" Your class advantage saves "+fmt(saved)+" AC.":""}{walletBalance!==null?" Your balance will move from "+fmt(walletBalance)+" AC to "+fmt(Math.max(0,walletBalance-price))+" AC.":""} Ownership is permanent once completed.</p>{walletBalance!==null&&walletBalance<price&&<p className="error">You need {fmt(price-walletBalance)} more AC. <Link href="/wallet">Add credits ↗</Link></p>}<div className="inline-confirmation-actions"><button type="button" className="btn" onClick={()=>setPendingPurchase(null)} disabled={actions.isBusy("market:purchase:"+item.id)}>Cancel</button><button type="button" className="btn primary" disabled={actions.isBusy("market:purchase:"+item.id)||(walletBalance!==null&&walletBalance<price)} onClick={()=>void buy(item)}>{actions.isBusy("market:purchase:"+item.id)?"Processing…":walletBalance!==null&&walletBalance<price?"Insufficient AC":"Confirm · "+fmt(price)+" AC"}</button></div></div>:<button className="btn primary" disabled={actions.isBusy("market:purchase:"+item.id)||!userId} onClick={()=>{actions.reset("market:purchase:"+item.id);setPendingPurchase(item.id);}}>{!userId?"Sign in to buy":"Review purchase ↗"}</button>}</>}</div>{actions.states["market:purchase:"+item.id]&&<AreaActionFeedback state={actions.states["market:purchase:"+item.id]} />}{actions.states["market:equip:"+item.id]&&<AreaActionFeedback state={actions.states["market:equip:"+item.id]} />}</div></article>})}</div>}</>}
 <p className="market-footnote">AC is internal AREA currency. Naira equivalents are reference values only; these purchases are not naira payments and cannot be cashed out. Member discounts are applied by the purchase system itself. External payment rails are not active yet.</p></div>;
}
