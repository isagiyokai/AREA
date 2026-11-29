"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function CommunityInviteAccept({token}:{token:string}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function accept(){setBusy(true);setError("");try{const sb=createClient();const {data:{user}}=await sb.auth.getUser();if(!user){router.push("/login?next="+encodeURIComponent("/society/invite/"+token));return;}const {error:e}=await sb.rpc("redeem_area_community_invite",{p_invite_token:token});if(e)throw e;router.replace("/society");router.refresh();}catch(e){setError(e instanceof Error?e.message:"This invitation could not be used.");}finally{setBusy(false);}}
 return <section style={{maxWidth:520,margin:"10vh auto",padding:24,border:"1px solid var(--line)",background:"var(--paper)"}}><span className="mini-label">AREA / SOCIETY / INVITATION</span><h1 style={{font:"700 28px Georgia,serif",margin:"10px 0"}}>You have a seat waiting.</h1><p style={{fontSize:13,lineHeight:1.6,color:"var(--muted)"}}>Accept this invitation to join the community. AREA entry requirements and active community bans still apply.</p><button className="btn primary" disabled={busy} onClick={()=>void accept()}>{busy?"Checking invitation…":"Accept invitation ↗"}</button>{error&&<p role="alert" style={{fontSize:11,color:"var(--accent)"}}>{error}</p>}</section>;
}