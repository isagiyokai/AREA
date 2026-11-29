"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Member = { user_id: string; username: string; display_name: string; area_class: string | null; area_grade: string | null; role: "owner" | "moderator" | "member"; joined_at: string; };
const panelStyle: CSSProperties = { margin: "18px 0 24px", padding: "16px", background: "var(--paper)", border: "1px solid var(--line)" };
const rowStyle: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "11px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" };
const actionStyle: CSSProperties = { border: "1px solid var(--line)", background: "transparent", padding: "7px 9px", fontSize: "10px", fontWeight: 700, cursor: "pointer" };

export default function CommunityMembersPanel({ communityId, isOwner }: { communityId: string; isOwner: boolean }) {
  const router = useRouter();
  const [members,setMembers] = useState<Member[]>([]);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState<string|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [confirming,setConfirming] = useState<string|null>(null);
  const loadMembers = useCallback(async () => {
    setLoading(true);
    const { data,error:loadError } = await createClient().rpc("get_area_community_members",{p_community_id:communityId});
    if(loadError) setError(loadError.message); else { setError(""); setMembers((data??[]) as Member[]); }
    setLoading(false);
  },[communityId]);
  useEffect(()=>{ void loadMembers(); },[loadMembers]);
  async function act(member:Member,action:"promote"|"demote"|"remove"|"transfer") {
    const key=member.user_id+":"+action;
    if(confirming!==key){setConfirming(key);return;}
    setBusy(key);setError("");setNotice("");setConfirming(null);
    const result=action==="transfer"
      ?await createClient().rpc("transfer_area_community_ownership",{p_community_id:communityId,p_target_user_id:member.user_id})
      :await createClient().rpc("manage_area_community_member",{p_community_id:communityId,p_target_user_id:member.user_id,p_action:action});
    const actionError=result.error;
    if(actionError) setError(actionError.message);
    else {setNotice(action==="remove"?"Member removed.":action==="promote"?"Moderator appointed.":action==="demote"?"Moderator role removed.":"Ownership transferred.");await loadMembers();router.refresh();}
    setBusy(null);
  }
  return <section style={panelStyle} aria-label="Community members">
    <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:10,marginBottom:8}}>
      <div><span className="mini-label">THE PEOPLE HERE</span><h2 style={{font:"700 21px Georgia,serif",margin:"7px 0 2px"}}>Members</h2></div>
      <span style={{color:"var(--muted)",font:"10px 'Courier New',monospace"}}>{members.length}{members.length===200?"+":""} shown</span>
    </div>
    <p style={{margin:"0 0 12px",color:"var(--muted)",fontSize:11,lineHeight:1.6}}>The member directory is visible only to people who have joined this community.</p>
    {error&&<p role="alert" style={{color:"var(--accent)",fontSize:11}}>{error}</p>}
    {notice&&<p role="status" style={{color:"var(--green)",fontSize:11}}>{notice}</p>}
    {loading?<p style={{color:"var(--muted)",fontSize:11}}>Loading members…</p>:members.length===0?<p style={{color:"var(--muted)",fontSize:11}}>No members to show yet.</p>:members.map(member=>{
      const key=member.user_id;
      return <div key={member.user_id} style={rowStyle}>
        <div style={{minWidth:0,flex:"1 1 180px"}}>
          <Link href={"/u/"+encodeURIComponent(member.username)} style={{fontWeight:800,fontSize:12}}>{member.display_name||member.username}</Link>
          <div style={{color:"var(--muted)",font:"10px 'Courier New',monospace",marginTop:4}}>@{member.username} · {(member.area_grade||member.area_class||"Citizen").replaceAll("_"," ")}</div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
          <span style={{border:"1px solid var(--line)",padding:"5px 7px",color:member.role==="owner"?"var(--accent)":"var(--muted)",font:"9px 'Courier New',monospace",textTransform:"uppercase"}}>{member.role}</span>
          {isOwner&&member.role!=="owner"&&<>
            {member.role==="member"?<button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void act(member,"promote")}>{busy===key+":promote"?"Working…":confirming===key+":promote"?"Confirm appoint":"Make moderator"}</button>:<button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void act(member,"demote")}>{busy===key+":demote"?"Working…":confirming===key+":demote"?"Confirm demote":"Remove moderator"}</button>}
            <button type="button" style={{...actionStyle,color:"var(--accent)"}} disabled={!!busy} onClick={()=>void act(member,"remove")}>{busy===key+":remove"?"Working…":confirming===key+":remove"?"Confirm remove":"Remove"}</button><button type="button" style={{...actionStyle,color:"var(--accent)"}} disabled={!!busy} onClick={()=>void act(member,"transfer")}>{busy===key+":transfer"?"Working…":confirming===key+":transfer"?"Confirm transfer":"Transfer ownership"}</button>
          </>}
        </div>
      </div>;
    })}
    {confirming&&<p style={{color:"var(--muted)",fontSize:10,marginBottom:0}}>Select the same action again to confirm, or choose another action to cancel.</p>}
  </section>;
}
