"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Report = {
 report_id:string;target_type:"post"|"reply";target_id:string;reason:string;details:string|null;
 status:string;severity:string;created_at:string;reporter_username:string;target_username:string|null;
 target_content:string|null;target_post_id:string|null;
};
type HiddenContent = {
 action_id:string;target_type:"post"|"reply";target_id:string;content:string;author_id:string;
 author_username:string;hidden_at:string;reason:string;hidden_by_username:string;
};
const actionStyle={border:"1px solid var(--line)",background:"transparent",padding:"7px 9px",fontSize:10,cursor:"pointer"} as const;
const fieldStyle={width:"100%",padding:9,border:"1px solid var(--line)",background:"var(--bg)",color:"inherit",fontSize:11} as const;

export default function CommunityModerationPanel({communityId}:{communityId:string}){
 const router=useRouter();
 const [reports,setReports]=useState<Report[]>([]);
 const [hidden,setHidden]=useState<HiddenContent[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState<string|null>(null);
 const [confirming,setConfirming]=useState<string|null>(null);
 const [hideTarget,setHideTarget]=useState<string|null>(null);
 const [hideReason,setHideReason]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);const sb=createClient();
  const [queue,hiddenResult]=await Promise.all([
   sb.rpc("get_area_community_moderation_queue",{p_community_id:communityId}),
   sb.rpc("get_area_community_hidden_content",{p_community_id:communityId})
  ]);
  if(queue.error)setError(queue.error.message);else{setError("");setReports((queue.data??[]) as Report[]);}
  if(hiddenResult.error)setError(current=>current||hiddenResult.error.message);else setHidden((hiddenResult.data??[]) as HiddenContent[]);
  setLoading(false);
 },[communityId]);
 useEffect(()=>{void load();},[load]);
 async function act(report:Report,action:"under_review"|"resolve"|"dismiss"|"hide"){
  const key=report.report_id+":"+action;
  if(confirming!==key){setConfirming(key);return;}
  if(action==="hide"&&hideReason.trim().length<3){setError("Add a short reason before hiding this content.");return;}
  setBusy(key);setConfirming(null);setError("");setNotice("");
  const {error:e}=await createClient().rpc("moderate_area_community_report_action",{p_community_id:communityId,p_report_id:report.report_id,p_action:action,p_reason:action==="hide"?hideReason.trim():""});
  if(e)setError(e.message);
  else{setNotice(action==="hide"?"Content hidden from the community. The author and community moderators can still view it.":action==="under_review"?"Report moved into review.":action==="resolve"?"Report resolved without hiding the content.":"Report dismissed.");setHideTarget(null);setHideReason("");await load();router.refresh();}
  setBusy(null);
 }
 async function restore(item:HiddenContent){
  const key=item.target_id+":restore";if(confirming!==key){setConfirming(key);return;}
  setBusy(key);setConfirming(null);setError("");setNotice("");
  const {error:e}=await createClient().rpc("restore_area_community_content",{p_community_id:communityId,p_target_type:item.target_type,p_target_id:item.target_id,p_reason:"Restored after community moderator review."});
  if(e)setError(e.message);else{setNotice("Content restored to the community.");await load();router.refresh();}
  setBusy(null);
 }
 const date=(value:string)=>new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
 return <section style={{margin:"18px 0",padding:16,border:"1px solid var(--line)",background:"var(--paper)"}} aria-label="Community moderation">
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:12,flexWrap:"wrap"}}><div><span className="mini-label">COMMUNITY STEWARDSHIP</span><h2 style={{font:"700 21px Georgia,serif",margin:"7px 0 2px"}}>Moderation queue</h2></div><span style={{color:"var(--muted)",font:"10px 'Courier New',monospace"}}>{reports.length} open reports</span></div>
  <p style={{color:"var(--muted)",fontSize:11,lineHeight:1.6,margin:"8px 0 13px"}}>Review applies only to this community. Hiding content does not penalise the author across AREA; the author and community moderators retain access.</p>
  {error&&<p role="alert" style={{color:"var(--accent)",fontSize:11}}>{error}</p>}{notice&&<p role="status" style={{color:"var(--green)",fontSize:11}}>{notice}</p>}
  {loading?<p style={{color:"var(--muted)",fontSize:11}}>Loading reports…</p>:reports.length===0?<p style={{color:"var(--muted)",fontSize:11}}>No open reports for this community.</p>:reports.map(report=>{
   const targetUrl=report.target_type==="post"?"/p/"+report.target_id:report.target_post_id?"/p/"+report.target_post_id:null;
   const hideKey=report.report_id+":hide";
   return <article key={report.report_id} style={{borderTop:"1px solid var(--line)",padding:"13px 0",display:"grid",gap:8}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong style={{fontSize:12}}>{report.reason.replaceAll("_"," ")} · {report.target_type}</strong><span style={{color:"var(--muted)",font:"10px 'Courier New',monospace"}}>{report.status.replaceAll("_"," ").toUpperCase()}</span></div>
    {report.target_content&&<blockquote style={{margin:0,padding:"9px 11px",borderLeft:"2px solid var(--line)",background:"var(--bg)",fontSize:12,lineHeight:1.6}}>{report.target_content.slice(0,360)}{report.target_content.length>360?"…":""}</blockquote>}
    {report.details&&<p style={{margin:0,color:"var(--muted)",fontSize:11}}>Report context: {report.details}</p>}
    <small style={{color:"var(--muted)",fontSize:10}}>Reported by @{report.reporter_username} · {report.target_username?"Content by @"+report.target_username+" · ":""}{date(report.created_at)}</small>
    <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center"}}>{targetUrl&&<Link className="text-action" href={targetUrl}>Open conversation ↗</Link>}<span style={{flex:1}}/>
     <button type="button" disabled={!!busy} onClick={()=>void act(report,"under_review")} style={actionStyle}>{busy===report.report_id+":under_review"?"Working…":confirming===report.report_id+":under_review"?"Confirm review":"Review"}</button>
     <button type="button" disabled={!!busy} onClick={()=>void act(report,"resolve")} style={actionStyle}>{busy===report.report_id+":resolve"?"Working…":confirming===report.report_id+":resolve"?"Confirm resolve":"Resolve only"}</button>
     <button type="button" disabled={!!busy} onClick={()=>void act(report,"dismiss")} style={{...actionStyle,color:"var(--muted)"}}>{busy===report.report_id+":dismiss"?"Working…":confirming===report.report_id+":dismiss"?"Confirm dismiss":"Dismiss"}</button>
     <button type="button" disabled={!!busy} onClick={()=>{setHideTarget(hideTarget===report.report_id?null:report.report_id);setHideReason("");setConfirming(null);}} style={{...actionStyle,color:"var(--accent)"}}>Hide in community</button>
    </div>
    {hideTarget===report.report_id&&<div style={{display:"grid",gap:7,padding:"4px 0 8px"}}><label htmlFor={"hide-reason-"+report.report_id} style={{fontSize:10,fontWeight:700}}>Why should this content be hidden?</label><textarea id={"hide-reason-"+report.report_id} value={hideReason} onChange={e=>setHideReason(e.target.value)} maxLength={500} rows={2} style={fieldStyle} placeholder="Record the community rule or concern."/><button type="button" className="btn primary" disabled={!!busy||hideReason.trim().length<3} onClick={()=>void act(report,"hide")}>{busy===hideKey?"Hiding…":confirming===hideKey?"Confirm hide":"Confirm hide content"}</button></div>}
   </article>;
  })}
  <div style={{borderTop:"1px solid var(--line)",marginTop:16,paddingTop:14}}><span className="mini-label">CONTENT RESTRICTED HERE</span><h3 style={{font:"700 17px Georgia,serif",margin:"6px 0 8px"}}>Hidden content</h3>
   {!hidden.length?<p style={{fontSize:11,color:"var(--muted)"}}>Nothing is currently hidden in this community.</p>:hidden.map(item=>{const key=item.target_id+":restore";return <div key={item.action_id} style={{borderTop:"1px solid var(--line)",padding:"11px 0",display:"grid",gap:6}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong style={{fontSize:11}}>{item.target_type} by @{item.author_username}</strong><small style={{fontSize:9,color:"var(--muted)"}}>{date(item.hidden_at)}</small></div>
    <p style={{fontSize:11,lineHeight:1.5,margin:0}}>{item.content?.slice(0,300)}{item.content&&item.content.length>300?"…":""}</p><small style={{fontSize:10,color:"var(--muted)"}}>Reason: {item.reason} · Hidden by @{item.hidden_by_username}</small>
    <div><button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void restore(item)}>{busy===key?"Restoring…":confirming===key?"Confirm restore":"Restore content"}</button></div>
   </div>;})}
  </div>
  {confirming&&<p style={{marginBottom:0,color:"var(--muted)",fontSize:10}}>Select the same action again to confirm.</p>}
 </section>;
}
