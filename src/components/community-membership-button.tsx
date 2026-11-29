"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
type AccessMode="open"|"approval"|"invite_only";
export default function CommunityMembershipButton({communityId,isMember,isOwner,signedIn,accessMode}:{communityId:string;isMember:boolean;isOwner:boolean;signedIn:boolean;accessMode:AccessMode}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState(""),[pending,setPending]=useState(false);
 useEffect(()=>{if(!signedIn||isMember||accessMode!=="approval")return;void createClient().rpc("get_my_area_community_join_request",{p_community_id:communityId}).then(({data})=>{const row=Array.isArray(data)?data[0]:data;setPending(row?.status==="pending");});},[communityId,signedIn,isMember,accessMode]);
 async function toggle(){if(!signedIn){router.push("/login");return;}setBusy(true);setError("");try{const sb=createClient();const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error("Sign in to continue.");const result=isMember?await sb.rpc("leave_area_community",{p_community_id:communityId}):accessMode==="approval"?await sb.rpc("request_area_community_join",{p_community_id:communityId,p_message:""}):await sb.rpc("join_area_community",{p_community_id:communityId});if(result.error)throw result.error;if(!isMember&&accessMode==="approval")setPending(true);router.refresh();}catch(e){setError(e instanceof Error?e.message:"Could not update membership.");}finally{setBusy(false);}}
 const label=isMember?"Leave community":accessMode==="approval"?(pending?"Request pending":"Request to join"):accessMode==="invite_only"?"Invitation required":"Join community";
 return <div className="society-membership-action">{isOwner?<span className="society-owner-tag">FOUNDER</span>:<button className={isMember?"btn":"btn primary"} disabled={busy||(!isMember&&accessMode==="invite_only")||pending} onClick={()=>void toggle()}>{busy?"Updating…":label}</button>}{accessMode==="invite_only"&&!isMember&&<small>Ask a member for an invitation link.</small>}{error&&<small className="error">{error}</small>}</div>;
}