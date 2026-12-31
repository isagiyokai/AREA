import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
type AreaGradeLadderRow={grade_step:number;grade_title:string;charter_minimum_step:number};
import TerritoriesBoard from "@/components/territories-board";
import { throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
export default async function TerritoriesPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");const {data:{user},error:authError}=await supabase.auth.getUser();throwAreaLoadError(authError,"your account session");if(!user)redirect("/login");
 const {data:citizenProfile,error:citizenProfileError}=await supabase.from("profiles").select("area_class,area_grade,area_entry_tier").eq("id",user.id).maybeSingle();
 const [slumsLadderResult,lapoLadderResult,nepoLadderResult]=await Promise.all([
  supabase.rpc("get_area_grade_ladder",{p_class:"slums"}),
  supabase.rpc("get_area_grade_ladder",{p_class:"lapo"}),
  supabase.rpc("get_area_grade_ladder",{p_class:"nepo"})
 ]);
 const gradeLadderResults=[slumsLadderResult,lapoLadderResult,nepoLadderResult];
 const slumsLadder=(slumsLadderResult.data??[]) as AreaGradeLadderRow[];
 const lapoLadder=(lapoLadderResult.data??[]) as AreaGradeLadderRow[];
 const nepoLadder=(nepoLadderResult.data??[]) as AreaGradeLadderRow[];
 const gradeLadders:{slums:AreaGradeLadderRow[];lapo:AreaGradeLadderRow[];nepo:AreaGradeLadderRow[]}={slums:slumsLadder,lapo:lapoLadder,nepo:nepoLadder};
 const thresholdFor=(rows:AreaGradeLadderRow[])=>rows.find(row=>row.grade_step===row.charter_minimum_step)?.grade_title??null;
 const charterThresholds={slums:thresholdFor(slumsLadder),lapo:thresholdFor(lapoLadder),nepo:thresholdFor(nepoLadder)};
 const {data:territoryRows,error:territoryError}=await supabase.from("agbero_territories").select("id,name,description,stamp_duty_ac,access_mode,owner_id,owner:profiles!agbero_territories_owner_id_fkey(username,display_name)").eq("active",true).order("created_at",{ascending:true});
 const {data:charterApplication,error:charterError}=await supabase.from("area_territory_charter_applications").select("id,proposed_name,status,created_at").eq("applicant_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
 const {data:membershipRow,error:membershipError}=await supabase.from("agbero_memberships").select("id,territory_id,citizen_id,duty_due_ac,duty_paid_ac,recharge_due_ac,recharge_paid_ac,recharge_obligation,recharge_obligation_completed,entered_at,noncash_obligation,noncash_completed").eq("citizen_id",user.id).eq("status","inside").maybeSingle();
 const {data:ownedRows,error:ownedError}=await supabase.from("agbero_territories").select("id,name,description,stamp_duty_ac,access_mode,owner_id").eq("owner_id",user.id).eq("active",true);
 const ownerIds=(ownedRows??[]).map(t=>t.id);
 const {data:memberRows,error:membersError}=ownerIds.length?await supabase.from("agbero_memberships").select("id,territory_id,citizen_id,duty_due_ac,duty_paid_ac,recharge_due_ac,recharge_paid_ac,recharge_obligation,recharge_obligation_completed,entered_at,noncash_obligation,noncash_completed").in("territory_id",ownerIds).eq("status","inside"): {data:[] as {id:string;territory_id:string;citizen_id:string;duty_due_ac:number;duty_paid_ac:number;recharge_due_ac:number;recharge_paid_ac:number;recharge_obligation:string|null;recharge_obligation_completed:boolean;entered_at:string;noncash_obligation:string|null;noncash_completed:boolean}[]};
 const ids=Array.from(new Set((memberRows??[]).map(m=>m.citizen_id)));
 const {data:profiles,error:profilesError}=ids.length?await supabase.from("profiles").select("id,username,display_name").in("id",ids):{data:[] as {id:string;username:string;display_name:string|null}[]};
 const profileMap=new Map((profiles??[]).map(p=>[p.id,p]));
 const territories=(territoryRows??[]).map(t=>({...t,owner:Array.isArray(t.owner)?t.owner[0]??null:t.owner}));
 const challengePairs=await Promise.all(territories.map(async t=>{const {data,error}=await supabase.rpc("get_area_territory_challenge_status",{p_territory_id:t.id});return [t.id,data??null,error] as const;}));
 const challenges=Object.fromEntries(challengePairs.map(([id,data])=>[id,data]));
 const loadError=[citizenProfileError,territoryError,charterError,membershipError,ownedError,membersError,profilesError,...gradeLadderResults.map(result=>result.error),...challengePairs.map(([, ,error])=>error)].some(Boolean)?"Some territory information could not be loaded. Refresh the page before entering, founding, or managing territory. Your data has not been changed.":null;
 const classKey=String(citizenProfile?.area_class??"");
 const ladder:AreaGradeLadderRow[]=classKey==="slums"?gradeLadders.slums:classKey==="lapo"?gradeLadders.lapo:classKey==="nepo"?gradeLadders.nepo:[];
 const thresholdRow=ladder.find(row=>row.grade_step===row.charter_minimum_step);
 const currentGrade=citizenProfile?.area_grade??"Unassigned";
 const currentGradeRow=ladder.find(row=>row.grade_title===currentGrade);
 const requiredGrade=thresholdRow?.grade_title??null;
 const charterEligible=!!citizenProfile?.area_entry_tier&&!!thresholdRow&&!!currentGradeRow&&currentGradeRow.grade_step>=thresholdRow.grade_step;
 const charterEligibility=!citizenProfile?.area_entry_tier?"Complete your AREA entry before applying for a territory charter.":!requiredGrade?"Your current class is not eligible for a territory charter.":charterEligible?`Your current grade, ${currentGrade}, meets the ${requiredGrade} charter threshold.`:`Your current grade is ${currentGrade}. Reach ${requiredGrade} to apply.`;
 const membership=membershipRow?{...membershipRow,territory_name:territories.find(t=>t.id===membershipRow.territory_id)?.name??"this territory",access_mode:territories.find(t=>t.id===membershipRow.territory_id)?.access_mode??"open"}:null;
 const ownedMembers=(memberRows??[]).map(m=>({...m,territory_name:ownedRows?.find(t=>t.id===m.territory_id)?.name??"Territory",username:profileMap.get(m.citizen_id)?.username??"unknown",display_name:profileMap.get(m.citizen_id)?.display_name??"Citizen"}));
 return <main className="shell territory-shell"><section className="territory-masthead"><span className="eyebrow">AREA / TERRITORIES</span><h1>Every ground<br/>has its <em>Agbero.</em></h1><p>Territory rules, public influence and leadership that can change hands. One shared society; many corners of influence.</p></section>
 <div className="section-rule"><span>AGBERO TERRITORIES</span><span>POWER IS NEVER PERMANENT</span></div>
 {(territoryRows??[]).length>0&&<section className="territory-entry-guide" aria-label="Territory entry costs and rules"><span className="mini-label">BEFORE YOU CONFIRM ENTRY</span><p>Open passage is free to enter and leave. Tollbound passage applies the territory’s stamp duty and the shared entry recharge; settle them or complete an agreed non-cash obligation before leaving.</p></section>}
 <TerritoriesBoard loadError={loadError} charterThresholds={charterThresholds} charterEligible={charterEligible} charterEligibility={charterEligibility} territories={territories} membership={membership} charterApplication={charterApplication} ownedTerritories={(ownedRows??[]).map(t=>({...t,owner:null}))} ownedMembers={ownedMembers} challenges={challenges}/>
 <footer className="site-footer"><span>AREA / TERRITORIES</span><span>Citizen challenge · public succession</span><Link href="/">Back to the street ↗</Link></footer></main>;
}