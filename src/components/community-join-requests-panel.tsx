"use client";
import { useCallback,useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
type RequestRow={request_id:string;user_id:string;username:string;display_name:string;message:string;created_at:string};
export default function CommunityJoinRequestsPanel({communityId}:{communityId:string}){
 const [rows,setRows]=useState<RequestRow[]>([]),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{const {data,error:e}=await createClient().rpc("get_area_community_join_requests",{p_community_id:communityId});if(e)setError(e.message);else{setError("");setRows((data??[]) as RequestRow[]);}},[communityId]);
 useEffect(()=>{void load();},[load]);
 async function review(row:RequestRow,decision:"approve"|"reject"){
  setBusy(row.request_id);setError("");setNotice("");
  const {error:e}=await createClient().rpc("review_area_community_join_request",{p_community_id:communityId,p_request_id:row.request_id,p_decision:decision,p_review_note:""});
  if(e)setError(e.message);else{setNotice(decision==="approve"?"Join request approved.":"Join request declined.");await load();}
  setBusy(null);
 }
 return <section id="join-requests" style={{margin:"16px 0",padding:"14px 16px",border:"1px solid var(--line)",background:"var(--paper)"}}>
  <span className="mini-label">COMMUNITY ACCESS</span><h2 style={{font:"700 19px Georgia,serif",margin:"6px 0 10px"}}>Join requests</h2>
  {error&&<p role="alert" style={{fontSize:11,color:"var(--accent)"}}>{error}</p>}
  {notice&&<p role="status" style={{fontSize:11,color:"var(--green)"}}>{notice}</p>}
  {!rows.length?<p style={{fontSize:11,color:"var(--muted)"}}>No pending requests.</p>:rows.map(row=><div key={row.request_id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",padding:"10px 0",borderTop:"1px solid var(--line)"}}>
   <div style={{minWidth:0,flex:"1 1 180px"}}><strong style={{fontSize:12}}>{row.display_name||row.username}</strong><div style={{font:"10px 'Courier New',monospace",color:"var(--muted)"}}>@{row.username} · {new Intl.DateTimeFormat("en-NG",{dateStyle:"medium"}).format(new Date(row.created_at))}</div>{row.message&&<p style={{fontSize:11,margin:"5px 0 0",color:"var(--muted)"}}>{row.message}</p>}</div>
   <div style={{display:"flex",gap:6}}><button type="button" className="btn primary" disabled={!!busy} onClick={()=>void review(row,"approve")}>{busy===row.request_id?"Working…":"Approve"}</button><button type="button" className="btn" disabled={!!busy} onClick={()=>void review(row,"reject")}>Decline</button></div>
  </div>)}
 </section>;
}