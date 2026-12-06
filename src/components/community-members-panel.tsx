"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Member = { user_id: string; username: string; display_name: string; area_class: string | null; area_grade: string | null; role: "owner" | "moderator" | "member"; joined_at: string; };
type Ban = { id: string; user_id: string; username: string; display_name: string; reason: string; banned_at: string; expires_at: string | null; banned_by_username: string; };
const panelStyle: CSSProperties = { margin: "18px 0 24px", padding: "16px", background: "var(--paper)", border: "1px solid var(--line)" };
const rowStyle: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "11px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" };
const actionStyle: CSSProperties = { border: "1px solid var(--line)", background: "transparent", padding: "7px 9px", fontSize: "10px", fontWeight: 700, cursor: "pointer" };
const fieldStyle: CSSProperties = { width: "100%", border: "1px solid var(--line)", background: "var(--paper)", color: "inherit", padding: "9px", fontSize: "12px" };

export default function CommunityMembersPanel({ communityId, isOwner, isModerator }: { communityId: string; isOwner: boolean; isModerator: boolean }) {
  const router = useRouter();
  const [members,setMembers] = useState<Member[]>([]);
  const [bans,setBans] = useState<Ban[]>([]);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState<string|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [confirming,setConfirming] = useState<string|null>(null);
  const [banTarget,setBanTarget] = useState<string|null>(null);
  const [banReason,setBanReason] = useState("");
  const [banDuration,setBanDuration] = useState("168");
  const [memberSearch,setMemberSearch] = useState("");
  const [roleFilter,setRoleFilter] = useState<"all"|"owner"|"moderator"|"member">("all");

  const loadMembers = useCallback(async () => {
    setLoading(true);
    const client=createClient();
    const memberResult=await client.rpc("get_area_community_members",{p_community_id:communityId});
    const banResult=(isOwner||isModerator)
      ?await client.rpc("get_area_community_bans",{p_community_id:communityId})
      :{data:[],error:null};
    if(memberResult.error) setError(memberResult.error.message);
    else { setError(""); setMembers((memberResult.data??[]) as Member[]); }
    const banError=banResult.error;
    if(banError) setError(current=>current||banError.message);
    else setBans((banResult.data??[]) as Ban[]);
    setLoading(false);
  },[communityId,isOwner,isModerator]);
  useEffect(()=>{ void loadMembers(); },[loadMembers]);

  async function act(member:Member,action:"promote"|"demote"|"remove"|"transfer") {
    const key=member.user_id+":"+action;
    if(confirming!==key){setConfirming(key);return;}
    setBusy(key);setError("");setNotice("");setConfirming(null);
    const result=action==="transfer"
      ?await createClient().rpc("transfer_area_community_ownership",{p_community_id:communityId,p_target_user_id:member.user_id})
      :await createClient().rpc("manage_area_community_member",{p_community_id:communityId,p_target_user_id:member.user_id,p_action:action});
    if(result.error) setError(result.error.message);
    else {setNotice(action==="remove"?"Member removed.":action==="promote"?"Moderator appointed.":action==="demote"?"Moderator role removed.":"Ownership transferred.");await loadMembers();router.refresh();}
    setBusy(null);
  }

  async function submitBan(member:Member) {
    const key=member.user_id+":ban";
    if(banReason.trim().length<3){setError("Add a short reason before issuing a ban.");return;}
    setBusy(key);setError("");setNotice("");
    const result=await createClient().rpc("ban_area_community_member",{
      p_community_id:communityId,p_target_user_id:member.user_id,p_reason:banReason.trim(),
      p_duration_hours:banDuration==="permanent"?null:Number(banDuration)
    });
    if(result.error) setError(result.error.message);
    else {setNotice("Community ban issued. The citizen has been removed from this corner.");setBanTarget(null);setBanReason("");await loadMembers();router.refresh();}
    setBusy(null);
  }

  async function unban(ban:Ban) {
    const key=ban.id+":unban";
    if(confirming!==key){setConfirming(key);return;}
    setBusy(key);setError("");setNotice("");setConfirming(null);
    const result=await createClient().rpc("unban_area_community_member",{p_community_id:communityId,p_ban_id:ban.id});
    if(result.error) setError(result.error.message);
    else {setNotice("Ban lifted. The citizen may request to join again.");await loadMembers();}
    setBusy(null);
  }

  const formatExpiry=(value:string|null)=>value?new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Lagos"}).format(new Date(value)):"Permanent";
  const visibleMembers=members.filter(member=>{
    const query=memberSearch.trim().toLowerCase();
    const matchesQuery=!query||(member.username+" "+member.display_name+" "+(member.area_grade??"")+" "+(member.area_class??"")).toLowerCase().includes(query);
    return matchesQuery&&(roleFilter==="all"||member.role===roleFilter);
  });

  return <section style={panelStyle} aria-label="Community members and restrictions">
    <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:10,marginBottom:8}}>
      <div><span className="mini-label">THE PEOPLE HERE</span><h2 style={{font:"700 21px Georgia,serif",margin:"7px 0 2px"}}>Members</h2></div>
      <span style={{color:"var(--muted)",font:"10px 'Courier New',monospace"}}>{visibleMembers.length} of {members.length}{members.length===200?"+":""} shown</span>
    </div>
    <p style={{margin:"0 0 12px",color:"var(--muted)",fontSize:11,lineHeight:1.6}}>The member directory is visible only to people who have joined this community.</p>
    {error&&<p role="alert" style={{color:"var(--accent)",fontSize:11}}>{error}</p>}
    {notice&&<p role="status" style={{color:"var(--green)",fontSize:11}}>{notice}</p>}
    {!loading&&members.length>0&&<div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:8,margin:"12px 0"}}>
      <input aria-label="Search community members" type="search" value={memberSearch} onChange={e=>setMemberSearch(e.target.value)} placeholder="Find a citizen by name, username or grade…" style={fieldStyle}/>
      <select aria-label="Filter members by role" value={roleFilter} onChange={e=>setRoleFilter(e.target.value as typeof roleFilter)} style={{...fieldStyle,width:"auto",minWidth:112}}><option value="all">All roles</option><option value="owner">Owners</option><option value="moderator">Moderators</option><option value="member">Members</option></select>
    </div>}
    {loading?<p aria-live="polite" style={{color:"var(--muted)",fontSize:11}}>Loading members…</p>:members.length===0?<p style={{color:"var(--muted)",fontSize:11}}>No members to show yet.</p>:visibleMembers.length===0?<p style={{color:"var(--muted)",fontSize:11}}>No members match those filters.</p>:visibleMembers.map(member=>{
      const key=member.user_id;
      const canBan=member.role==="member"||(isOwner&&member.role==="moderator");
      return <div key={member.user_id} style={{borderTop:"1px solid var(--line)"}}>
        <div style={{...rowStyle,borderTop:0}}>
          <div style={{minWidth:0,flex:"1 1 180px"}}>
            <Link href={"/u/"+encodeURIComponent(member.username)} style={{fontWeight:800,fontSize:12}}>{member.display_name||member.username}</Link>
            <div style={{color:"var(--muted)",font:"10px 'Courier New',monospace",marginTop:4}}>@{member.username} · {(member.area_grade||member.area_class||"Citizen").replaceAll("_"," ")}</div>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
            <span style={{border:"1px solid var(--line)",padding:"5px 7px",color:member.role==="owner"?"var(--accent)":"var(--muted)",font:"9px 'Courier New',monospace",textTransform:"uppercase"}}>{member.role}</span>
            {isOwner&&member.role!=="owner"&&<>
              {member.role==="member"?<button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void act(member,"promote")}>{busy===key+":promote"?"Working…":confirming===key+":promote"?"Confirm appoint":"Make moderator"}</button>:<button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void act(member,"demote")}>{busy===key+":demote"?"Working…":confirming===key+":demote"?"Confirm demote":"Remove moderator"}</button>}
              <button type="button" style={{...actionStyle,color:"var(--accent)"}} disabled={!!busy} onClick={()=>void act(member,"remove")}>{busy===key+":remove"?"Working…":confirming===key+":remove"?"Confirm remove":"Remove"}</button>
              <button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void act(member,"transfer")}>{busy===key+":transfer"?"Working…":confirming===key+":transfer"?"Confirm transfer":"Transfer ownership"}</button>
            </>}
            {(isOwner||isModerator)&&canBan&&<button type="button" style={{...actionStyle,color:"var(--accent)"}} disabled={!!busy} onClick={()=>{setBanTarget(banTarget===key?null:key);setBanReason("");setError("");}}>{banTarget===key?"Close":"Ban"}</button>}
          </div>
        </div>
        {banTarget===key&&canBan&&<div style={{padding:"0 0 13px",display:"grid",gap:8}}>
          <label style={{fontSize:10,fontWeight:700}} htmlFor={"ban-reason-"+key}>Reason for restriction</label>
          <textarea id={"ban-reason-"+key} value={banReason} onChange={e=>setBanReason(e.target.value)} maxLength={500} rows={2} style={fieldStyle} placeholder="Explain which community rule was breached."/>
          <label style={{fontSize:10,fontWeight:700}} htmlFor={"ban-duration-"+key}>Duration</label>
          <select id={"ban-duration-"+key} value={banDuration} onChange={e=>setBanDuration(e.target.value)} style={fieldStyle}>
            <option value="24">24 hours</option><option value="168">7 days</option><option value="720">30 days</option><option value="permanent">Permanent</option>
          </select>
          <button type="button" className="btn primary" disabled={!!busy||banReason.trim().length<3} onClick={()=>void submitBan(member)}>{busy===key+":ban"?"Issuing ban…":"Confirm community ban"}</button>
          <small style={{color:"var(--muted)",fontSize:10}}>This removes the member from this community and prevents rejoining until the ban expires or is lifted. It does not impose a platform-wide penalty.</small>
        </div>}
      </div>;
    })}
    {(isOwner||isModerator)&&<div style={{marginTop:20,paddingTop:14,borderTop:"1px solid var(--line)"}}>
      <span className="mini-label">COMMUNITY RESTRICTIONS</span>
      <h3 style={{font:"700 17px Georgia,serif",margin:"6px 0 8px"}}>Active bans</h3>
      {bans.length===0?<p style={{fontSize:11,color:"var(--muted)"}}>No active community bans.</p>:bans.map(ban=><div key={ban.id} style={rowStyle}>
        <div style={{minWidth:0,flex:"1 1 180px"}}>
          <strong style={{fontSize:12}}>{ban.display_name||ban.username}</strong><div style={{font:"10px 'Courier New',monospace",color:"var(--muted)",marginTop:3}}>@{ban.username} · Until {formatExpiry(ban.expires_at)}</div>
          <p style={{fontSize:11,color:"var(--muted)",margin:"6px 0 0"}}>{ban.reason}</p>
          <small style={{fontSize:9,color:"var(--muted)"}}>Issued by @{ban.banned_by_username}</small>
        </div>
        <button type="button" style={actionStyle} disabled={!!busy} onClick={()=>void unban(ban)}>{busy===ban.id+":unban"?"Working…":confirming===ban.id+":unban"?"Confirm lift":"Lift ban"}</button>
      </div>)}
    </div>}
    {confirming&&<p style={{color:"var(--muted)",fontSize:10,marginBottom:0}}>Select the same action again to confirm, or choose another action to cancel.</p>}
  </section>;
}
