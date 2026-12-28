"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
type AccessMode="open"|"approval"|"invite_only";
type RequestRow={request_id:string;user_id:string;username:string;display_name:string;message:string;created_at:string};
type InviteRow={invite_id:string;created_at:string;expires_at:string;max_uses:number;uses_count:number;revoked_at:string|null};
const field={width:"100%",padding:10,border:"1px solid var(--line)",background:"var(--bg)",color:"var(--ink)",fontSize:12} as const;
const action={border:"1px solid var(--line)",background:"transparent",padding:"7px 9px",fontSize:10,fontWeight:700,cursor:"pointer"} as const;
export default function CommunityOwnerPanel({communityId,initialName,initialDescription,initialRules,initialAccessMode}:{communityId:string;initialName:string;initialDescription:string;initialRules:string;initialAccessMode:AccessMode}){
 const router=useRouter();
 const [open,setOpen]=useState(false),[name,setName]=useState(initialName),[description,setDescription]=useState(initialDescription),[rules,setRules]=useState(initialRules);
 const [accessMode,setAccessMode]=useState<AccessMode>(initialAccessMode),[savedMode,setSavedMode]=useState<AccessMode>(initialAccessMode);
 const [requests,setRequests]=useState<RequestRow[]>([]),[invites,setInvites]=useState<InviteRow[]>([]);
 const [inviteUrl,setInviteUrl]=useState(""),[expiry,setExpiry]=useState("168"),[maxUses,setMaxUses]=useState("1");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[accessDataLoaded,setAccessDataLoaded]=useState(false);
 const loadAccessData=useCallback(async()=>{
  setAccessDataLoaded(false);setError("");
  const sb=createClient();
  const [r,i]=await Promise.all([sb.rpc("get_area_community_join_requests",{p_community_id:communityId}),sb.rpc("get_area_community_invites",{p_community_id:communityId})]);
  const loadFailure=r.error??i.error;
  if(loadFailure){setError(loadFailure.message||"Could not load community access requests and invitations.");return;}
  setRequests((r.data??[]) as RequestRow[]);setInvites((i.data??[]) as InviteRow[]);setAccessDataLoaded(true);
 },[communityId]);
 useEffect(()=>{void loadAccessData();},[loadAccessData]);
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  const sb=createClient();
  const {error:saveError}=await sb.rpc("update_area_community_settings",{p_community_id:communityId,p_name:name.trim(),p_description:description.trim(),p_rules:rules.trim()});
  if(saveError){setError(saveError.message);setBusy(false);return;}
  if(accessMode!==savedMode){
   const {error:modeError}=await sb.rpc("set_area_community_access_mode",{p_community_id:communityId,p_access_mode:accessMode});
   if(modeError){setError(modeError.message);setBusy(false);return;}
   setSavedMode(accessMode);
  }
  setNotice("Community identity, rules and access settings updated.");setOpen(false);router.refresh();setBusy(false);
 }
 async function review(row:RequestRow,decision:"approve"|"reject"){
  setBusy(true);setError("");setNotice("");
  const {error:e}=await createClient().rpc("review_area_community_join_request",{p_community_id:communityId,p_request_id:row.request_id,p_decision:decision,p_review_note:""});
  if(e)setError(e.message);else{setNotice(decision==="approve"?"Join request approved.":"Join request declined.");await loadAccessData();router.refresh();}
  setBusy(false);
 }
 async function createInvite(){
  setBusy(true);setError("");setNotice("");setInviteUrl("");
  const {data,error:e}=await createClient().rpc("create_area_community_invite",{p_community_id:communityId,p_expires_hours:Number(expiry),p_max_uses:Number(maxUses)});
  if(e)setError(e.message);else{
   const row=Array.isArray(data)?data[0]:data;
   if(row?.invite_token){setInviteUrl(window.location.origin+"/society/invite/"+row.invite_token);setNotice("Invitation link created. Copy it now; the token is only shown once.");}
   await loadAccessData();
  }
  setBusy(false);
 }
 async function copyInvite(){
  try{await navigator.clipboard.writeText(inviteUrl);setNotice("Invitation link copied.");}
  catch{setError("Clipboard access was blocked. Select and copy the link manually.");}
 }
 async function revoke(invite:InviteRow){
  setBusy(true);setError("");setNotice("");
  const {error:e}=await createClient().rpc("revoke_area_community_invite",{p_community_id:communityId,p_invite_id:invite.invite_id});
  if(e)setError(e.message);else{setNotice("Invitation revoked.");await loadAccessData();}
  setBusy(false);
 }
 const date=(v:string)=>new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v));
 return <section style={{margin:"16px 0",padding:"13px 15px",border:"1px solid var(--line)",background:"var(--paper)"}}>
  <button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} style={{width:"100%",display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,border:0,background:"transparent",padding:0,textAlign:"left",cursor:"pointer"}}>
   <span><span className="mini-label">FOUNDER CONTROLS</span><strong style={{display:"block",font:"700 15px Georgia,serif",marginTop:5}}>Community identity, rules & access</strong></span>
   <span style={{font:"11px 'Courier New',monospace",color:"var(--accent)"}}>{open?"CLOSE −":"EDIT +"}</span>
  </button>
  {notice&&<p role="status" style={{color:"var(--green)",fontSize:11}}>{notice}</p>}
  {error&&<p role="alert" style={{color:"var(--accent)",fontSize:11}}>{error}</p>}
  {open&&<form onSubmit={save} style={{display:"grid",gap:11,marginTop:14}}>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>COMMUNITY NAME<input value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={48} required style={field}/></label>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>DESCRIPTION<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={280} rows={3} style={field}/></label>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>COMMUNITY RULES<textarea value={rules} onChange={e=>setRules(e.target.value)} maxLength={1200} rows={5} style={field}/></label>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>WHO CAN JOIN?<select value={accessMode} onChange={e=>setAccessMode(e.target.value as AccessMode)} style={field}><option value="open">Open — anyone who meets AREA entry rules</option><option value="approval">Request to join — owner or moderator approves</option><option value="invite_only">Invite only — valid invitation link required</option></select></label>
   <small style={{color:"var(--muted)",fontSize:10,lineHeight:1.5}}>Changing this affects new entries only. Existing members keep their membership. Active bans still take priority.</small>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><small style={{color:"var(--muted)",fontSize:10}}>Community URL stays fixed.</small><button className="btn primary" type="submit" disabled={busy||name.trim().length<3}>{busy?"Saving…":"Save changes"}</button></div>
  </form>}
  <div id="join-requests" style={{borderTop:"1px solid var(--line)",marginTop:16,paddingTop:14}}>
   <span className="mini-label">JOIN REQUESTS</span><h3 style={{font:"700 17px Georgia,serif",margin:"6px 0 8px"}}>People asking to enter</h3>
   {!accessDataLoaded?<p style={{fontSize:11,color:"var(--muted)"}}>{error?"Join requests unavailable until they can be verified.":"Loading join requests…"}</p>:!requests.length?<p style={{fontSize:11,color:"var(--muted)"}}>No pending requests.</p>:requests.map(row=><div key={row.request_id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",padding:"10px 0",borderTop:"1px solid var(--line)"}}>
    <div style={{minWidth:0,flex:"1 1 180px"}}><strong style={{fontSize:12}}>{row.display_name||row.username}</strong><div style={{font:"10px 'Courier New',monospace",color:"var(--muted)"}}>@{row.username} · {date(row.created_at)}</div>{row.message&&<p style={{fontSize:11,margin:"5px 0 0",color:"var(--muted)"}}>{row.message}</p>}</div>
    <div style={{display:"flex",gap:6}}><button type="button" style={action} disabled={busy} onClick={()=>void review(row,"approve")}>Approve</button><button type="button" style={{...action,color:"var(--accent)"}} disabled={busy} onClick={()=>void review(row,"reject")}>Decline</button></div>
   </div>)}
  </div>
  <div style={{borderTop:"1px solid var(--line)",marginTop:16,paddingTop:14}}>
   <span className="mini-label">INVITATION LINKS</span><h3 style={{font:"700 17px Georgia,serif",margin:"6px 0 8px"}}>Bring people in</h3>
   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
    <label style={{fontSize:10,color:"var(--muted)"}}>EXPIRES IN<select value={expiry} onChange={e=>setExpiry(e.target.value)} style={{...field,marginTop:5}}><option value="24">24 hours</option><option value="168">7 days</option><option value="336">14 days</option><option value="720">30 days</option></select></label>
    <label style={{fontSize:10,color:"var(--muted)"}}>MAX USES<select value={maxUses} onChange={e=>setMaxUses(e.target.value)} style={{...field,marginTop:5}}><option value="1">One person</option><option value="5">5 people</option><option value="10">10 people</option><option value="50">50 people</option><option value="100">100 people</option></select></label>
   </div>
   <button type="button" className="btn primary" disabled={busy||!accessDataLoaded} onClick={()=>void createInvite()} style={{marginTop:10}}>Create invitation link</button>
   {inviteUrl&&<div style={{marginTop:10,padding:10,border:"1px solid var(--line)",overflowWrap:"anywhere"}}><p style={{fontSize:10,color:"var(--muted)",margin:"0 0 7px"}}>This token is shown only once. Copy it before closing this panel.</p><code style={{fontSize:10}}>{inviteUrl}</code><div><button type="button" style={{...action,marginTop:8}} onClick={()=>void copyInvite()}>Copy invitation link</button></div></div>}
   {!accessDataLoaded?<p style={{fontSize:11,color:"var(--muted)"}}>{error?"Invitation links unavailable until they can be verified.":"Loading invitation links…"}</p>:invites.map(invite=><div key={invite.invite_id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,padding:"9px 0",borderTop:"1px solid var(--line)"}}>
    <span style={{fontSize:10,color:"var(--muted)"}}>{invite.uses_count}/{invite.max_uses} used · expires {date(invite.expires_at)}{invite.revoked_at?" · revoked":""}</span>
    {!invite.revoked_at&&<button type="button" style={action} disabled={busy} onClick={()=>void revoke(invite)}>Revoke</button>}
   </div>)}
  </div>
 </section>;
}