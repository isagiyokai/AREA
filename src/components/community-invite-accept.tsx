"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
type InvitePreview={community_name:string;community_slug:string;community_description:string;founder_username:string|null;expires_at:string};
export default function CommunityInviteAccept({token,preview,signedIn}:{token:string;preview:InvitePreview|null;signedIn:boolean}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function accept(){
  if(!preview)return;
  setBusy(true);setError("");
  try{
   const sb=createClient();
   const {data:{user}}=await sb.auth.getUser();
   if(!user){router.push("/login?next="+encodeURIComponent("/society/invite/"+token));return;}
   const {error:e}=await sb.rpc("redeem_area_community_invite",{p_invite_token:token});
   if(e){
    if(e.message.toLowerCase().includes("already a member")){
     router.replace("/society/"+encodeURIComponent(preview.community_slug));
     return;
    }
    throw e;
   }
   router.replace("/society/"+encodeURIComponent(preview.community_slug));
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"This invitation could not be used.");}
  finally{setBusy(false);}
 }
 const expiry=preview?new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short"}).format(new Date(preview.expires_at)):null;
 return <section style={{maxWidth:560,margin:"9vh auto",padding:"clamp(22px,5vw,34px)",border:"1px solid var(--line)",background:"var(--paper)"}}>
  <span className="mini-label">AREA / SOCIETY / INVITATION</span>
  {preview?<>
   <p className="mini-label" style={{marginTop:22}}>A PLACE HAS BEEN SAVED FOR YOU</p>
   <h1 style={{font:"700 clamp(28px,6vw,38px)/1.12 Georgia,serif",margin:"9px 0 12px"}}>You've been invited into {preview.community_name}.</h1>
   <p style={{fontSize:13,lineHeight:1.75,color:"var(--muted)"}}>{preview.community_description||"A community on AREA, ready for its next conversation."}</p>
   <div style={{borderTop:"1px solid var(--line)",borderBottom:"1px solid var(--line)",padding:"13px 0",margin:"18px 0",display:"grid",gap:5}}>
    <span className="mini-label">THE PEOPLE BEHIND THIS CORNER</span>
    <strong style={{fontSize:13}}>{preview.founder_username?"Founded by @"+preview.founder_username:"Started by an AREA citizen"}</strong>
    <small style={{fontSize:10,color:"var(--muted)"}}>This invitation expires {expiry}.</small>
   </div>
   <p style={{fontSize:12,lineHeight:1.7,color:"var(--muted)"}}>Join to take part in the community's conversations, meet its people and help shape what happens there. Its private posts and member details stay private until you are admitted.</p>
   <button className="btn primary" disabled={busy} onClick={()=>void accept()}>{busy?"Checking invitation…":signedIn?"Accept invitation ↗":"Sign in to accept ↗"}</button>
  </>:<>
   <p className="mini-label" style={{marginTop:22}}>INVITATION UNAVAILABLE</p>
   <h1 style={{font:"700 30px/1.12 Georgia,serif",margin:"9px 0 12px"}}>This invitation has closed.</h1>
   <p style={{fontSize:13,lineHeight:1.7,color:"var(--muted)"}}>It may have expired, been revoked or reached its use limit. Ask the person who shared it for a fresh invitation.</p>
   <Link className="btn" href="/society">Explore communities ↗</Link>
  </>}
  {error&&<p role="alert" style={{fontSize:11,color:"var(--accent)",marginTop:12}}>{error}</p>}
 </section>;
}
