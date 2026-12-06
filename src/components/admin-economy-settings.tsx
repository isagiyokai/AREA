"use client";
import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
const fields=[
 {key:"gbas_gbos_level_2_cost_ac",label:"Gbas Gbos / Heated escalation",suffix:"AC"},
 {key:"gbas_gbos_level_3_cost_ac",label:"Gbas Gbos / Full Wahala escalation",suffix:"AC"},
 {key:"ac_per_ngn",label:"AC per ₦1",suffix:"AC"},
 {key:"agbero_default_stamp_duty_ac",label:"Default Agbero stamp duty",suffix:"AC"},
 {key:"agbero_recharge_ac",label:"Agbero recharge per territory entry",suffix:"AC"},
 {key:"agbero_area_share_percent",label:"AREA share of Agbero duty",suffix:"%"},
 {key:"community_penance_area_share_percent",label:"AREA share of community penance",suffix:"%"},
 {key:"community_penance_fee_ac",label:"Standard Wolves penance",suffix:"AC"},
 {key:"community_forgiveness_return_fee_ac",label:"Forgiveness / early return fee",suffix:"AC"}
] as const;
type Key=typeof fields[number]["key"];
export default function AdminEconomySettings(){
 const [values,setValues]=useState<Record<Key,string>>({gbas_gbos_level_2_cost_ac:"0",gbas_gbos_level_3_cost_ac:"0",ac_per_ngn:"50",agbero_default_stamp_duty_ac:"0",agbero_recharge_ac:"500",agbero_area_share_percent:"0",community_penance_area_share_percent:"30",community_penance_fee_ac:"1000",community_forgiveness_return_fee_ac:"25000"});
 const [busy,setBusy]=useState<Key|null>(null),[saved,setSaved]=useState<Key|null>(null),[error,setError]=useState("");
 useEffect(()=>{let live=true;void createClient().from("area_economy_settings").select("setting_key,setting_value").then(({data})=>{if(!live)return;const next:Record<Key,string>={gbas_gbos_level_2_cost_ac:"0",gbas_gbos_level_3_cost_ac:"0",ac_per_ngn:"50",agbero_default_stamp_duty_ac:"0",agbero_recharge_ac:"500",agbero_area_share_percent:"0",community_penance_area_share_percent:"30",community_penance_fee_ac:"1000",community_forgiveness_return_fee_ac:"25000"};for(const row of data??[]){if(row.setting_key in next)next[row.setting_key as Key]=String(row.setting_value);}setValues(next);});return()=>{live=false;};},[]);
 async function save(key:Key){setBusy(key);setError("");setSaved(null);try{const value=Number(values[key]);if(!Number.isSafeInteger(value)||value<0)throw new Error("Enter a whole, non-negative number.");const {error}=await createClient().rpc("admin_update_area_economy_setting",{p_key:key,p_value:value});if(error)throw error;setSaved(key);}catch(e){setError(e instanceof Error?e.message:"Could not save this setting.");}finally{setBusy(null);}}
 return <section className="admin-economy-settings"><div className="admin-panel-head"><div><span className="mini-label">ECONOMY RULES</span><h2>Set the prices and splits</h2></div><span>OWNER CONFIGURATION</span></div><div className="admin-economy-grid">{fields.map(field=><div className="admin-economy-field" key={field.key}><label htmlFor={"economy-setting-"+field.key}>{field.label}</label><div><input id={"economy-setting-"+field.key} aria-label={field.label} inputMode="numeric" value={values[field.key]} onChange={e=>setValues(v=>({...v,[field.key]:e.target.value.replace(/[^0-9]/g,"")}))}/><span>{field.suffix}</span><button disabled={busy===field.key} onClick={()=>void save(field.key)}>{busy===field.key?"Saving…":saved===field.key?"Saved ✓":"Save"}</button></div>{field.suffix==="AC"&&Number(values.ac_per_ngn)>0&&<small className="economy-naira-reference">≈ ₦{new Intl.NumberFormat("en-NG",{maximumFractionDigits:2}).format(Number(values[field.key]||0)/Number(values.ac_per_ngn))} reference</small>}</div>)}</div><p>AC is AREA’s internal currency. The configured AC-per-naira rate is a reference for pricing and future top-ups, not a cash-out promise. Paid escalation remains free while its price is zero. Payment checkout stays disabled until a provider is integrated and verified.</p>{error&&<small className="error" role="alert">{error}</small>}{saved&&<small className="admin-save-status" role="status">Setting saved.</small>}</section>;
}