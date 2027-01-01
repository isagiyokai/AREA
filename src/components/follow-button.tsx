"use client";

import { useState } from "react";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionState } from "@/lib/use-area-action-state";
import { createClient } from "@/lib/supabase/client";

export default function FollowButton({
 profileId,
 currentUserId,
 initialFollowing,
 initialFollowers
}:{
 profileId:string;
 currentUserId:string|null;
 initialFollowing:boolean;
 initialFollowers:number;
}){
 const [following,setFollowing]=useState(initialFollowing);
 const [followers,setFollowers]=useState(initialFollowers);
 const action=useAreaActionState();

 async function toggle(){
  if(!currentUserId){window.location.href="/login";return;}
  if(currentUserId===profileId)return;
  if(!action.begin(following ? "Updating your connection…" : "Following…"))return;
  try{
   const supabase=createClient();
   if(following){
    const {error}=await supabase.from("follows").delete()
     .eq("follower_id",currentUserId).eq("followed_id",profileId);
    if(error)throw error;
    setFollowing(false);
    setFollowers(v=>Math.max(0,v-1));
    action.succeed("You have unfollowed this citizen.");
   }else{
    const {error}=await supabase.from("follows").insert({
     follower_id:currentUserId,
     followed_id:profileId
    });
    if(error)throw error;
    setFollowing(true);
    setFollowers(v=>v+1);
    action.succeed("You are now following this citizen.");
   }
  }catch(e){
   action.fail(e,"Could not update this connection.");
  }
 }

 if(currentUserId===profileId)return <span className="own-profile-note">THIS IS YOUR PROFILE</span>;
 return <div className="follow-control">
  <button type="button" className={following?"btn follow-button is-following":"btn primary follow-button"} onClick={()=>void toggle()} disabled={action.busy} aria-pressed={following}>
   {action.busy?"One moment…":following?"Following ·":"Follow this citizen"}
  </button>
  <span className="follow-count"><strong>{followers}</strong> {followers===1?"follower":"followers"}</span>
  <AreaActionFeedback state={action.state} className="follow-error" />
 </div>;
}