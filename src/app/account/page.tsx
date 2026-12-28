import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProfileEditor from "@/components/profile-editor";
import NotificationPreferences from "@/components/notification-preferences";
import DeleteAccountPanel from "@/components/delete-account-panel";
import { throwAreaLoadError } from "@/lib/area-load-error";

type Notification = {
 id:string;
 notification_type:string;
 message:string;
 actor_id:string|null;
 post_id:string|null;
 community_case_id:string|null;
 chronicle_entry_id:string|null;
 introduction_id:string|null;
 community_id:string|null;
 event_id:string|null;
 join_request_id:string|null;
 challenge_id:string|null;
 escalation_request_id:string|null;
 created_at:string;
 read_at:string|null;
};

export default async function Account(){
 const supabase=await createClient();
 if(!supabase)redirect("/login");
 const {data:{user},error:authError}=await supabase.auth.getUser();
 throwAreaLoadError(authError,"your account session");
 if(!user)redirect("/login");
 const [{data:profile,error:profileError},{data:notifications,error:notificationsError},{count:unreadCount,error:unreadError},{data:isAdmin,error:adminError},{data:penance,error:penanceError},{data:starterIntro,error:introError},{data:promotion,error:promotionError},{data:notificationPreferences,error:preferencesError}]=await Promise.all([
  supabase.from("profiles").select("username,display_name,bio,area_class,area_grade,area_entry_tier,created_at").eq("id",user.id).single(),
  supabase.from("notifications").select("id,notification_type,message,actor_id,post_id,community_case_id,chronicle_entry_id,introduction_id,community_id,event_id,join_request_id,challenge_id,escalation_request_id,created_at,read_at").eq("recipient_id",user.id).order("created_at",{ascending:false}).limit(30),
  supabase.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_id",user.id).is("read_at",null),
  supabase.rpc("is_area_admin"),
  supabase.from("citizen_penances").select("ends_at").eq("user_id",user.id).gt("ends_at",new Date().toISOString()).order("ends_at",{ascending:false}).limit(1).maybeSingle(),
  supabase.from("citizen_introductions").select("id,requester_id,introduced_id,target_class,status,created_at").or(`requester_id.eq.${user.id},introduced_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  supabase.from("area_grade_promotion_progress").select("current_grade,next_grade,qualified_posts,qualified_replies,distinct_responders,active_days,achievements,educated_endorsements,reputation_score,progress_percent,is_paused,pause_reason").eq("user_id",user.id).maybeSingle(),
  supabase.from("area_notification_preferences").select("social_enabled,arguments_enabled,community_enabled,chronicle_enabled,connections_enabled").eq("user_id",user.id).maybeSingle()
 ]);
 throwAreaLoadError(profileError,"your citizen profile");
 throwAreaLoadError(notificationsError,"your notifications");
 throwAreaLoadError(unreadError,"your unread notification count");
 throwAreaLoadError(adminError,"your account permissions");
 throwAreaLoadError(penanceError,"your community status");
 throwAreaLoadError(introError,"your starter introduction");
 throwAreaLoadError(promotionError,"your grade progress");
 throwAreaLoadError(preferencesError,"your notification preferences");
 const {data:entryTier,error:entryTierError}=profile?.area_entry_tier?await supabase.from("area_entry_tiers").select("grade_title,privileges").eq("tier_key",profile.area_entry_tier).maybeSingle():{data:null,error:null};
 throwAreaLoadError(entryTierError,"your class privileges");
 const {data:gradeLadderRows,error:gradeLadderError}=profile?.area_class?await supabase.rpc("get_area_grade_ladder",{p_class:profile.area_class}):{data:[],error:null};
 throwAreaLoadError(gradeLadderError,"your class grade path");
 const gradePath=((gradeLadderRows??[]) as {grade_title:string}[]).map(row=>row.grade_title);
 const currentGrade=profile?.area_grade??entryTier?.grade_title??"";
 const perks=entryTier?.privileges as {daily_callout_limit?:number;daily_escalation_limit?:number}|null;
 const gradeIndex=gradePath.indexOf(currentGrade);
 const entryGradeIndex=gradePath.indexOf(entryTier?.grade_title??"");
 const earnedGradeSteps=gradeIndex>=0&&entryGradeIndex>=0?Math.max(0,gradeIndex-entryGradeIndex):0;
 const gradeCalloutBonus=Math.min(4,earnedGradeSteps);
 const gradeEscalationBonus=Math.min(4,earnedGradeSteps);
 const effectiveCalloutLimit=(perks?.daily_callout_limit??10)+gradeCalloutBonus;
 const effectiveEscalationLimit=(perks?.daily_escalation_limit??2)+gradeEscalationBonus;
 const items=(notifications??[]) as Notification[];
 const actorIds=[...new Set(items.flatMap(n=>n.actor_id?[n.actor_id]:[]))];
 const {data:actors,error:actorsError}=actorIds.length?await supabase.from("profiles").select("id,username").in("id",actorIds):{data:[] as {id:string;username:string}[],error:null};
 throwAreaLoadError(actorsError,"notification senders");
 const actorNames=new Map((actors??[]).map(a=>[a.id,a.username]));
 const communityIds=[...new Set(items.flatMap(n=>n.community_id?[n.community_id]:[]))];
 const {data:notificationCommunities,error:notificationCommunitiesError}=communityIds.length?await supabase.from("area_communities").select("id,slug").in("id",communityIds):{data:[] as {id:string;slug:string}[],error:null};
 throwAreaLoadError(notificationCommunitiesError,"notification communities");
 const communitySlugs=new Map((notificationCommunities??[]).map(c=>[c.id,c.slug]));
 const unread=unreadCount??0;
 const introOtherId=starterIntro?(starterIntro.requester_id===user.id?starterIntro.introduced_id:starterIntro.requester_id):null;
 const {data:introOther,error:introOtherError}=introOtherId?await supabase.from("profiles").select("username,display_name").eq("id",introOtherId).maybeSingle():{data:null,error:null};
 throwAreaLoadError(introOtherError,"your starter connection");
 return <main className="shell account-shell">
  <section className="account-intro"><div className="eyebrow">{isAdmin?"AREA ADMIN":profile?.area_class?"Citizen file / "+profile.area_class.toUpperCase()+(profile.area_grade?" · "+profile.area_grade:""):"Citizen file"}</div><h1>{profile?.display_name||"AREA Citizen"}</h1><p>@{profile?.username||"citizen"} <span>·</span> Joined {profile?.created_at?new Date(profile.created_at).toLocaleDateString():"recently"}</p></section>
  {starterIntro&&<section className="starter-intro-banner" id="starter-introduction"><span className="mini-label">STARTER CONNECTION / {starterIntro.target_class.toUpperCase()}</span>{starterIntro.status==="pending"?<><strong>Your introduction is in the queue.</strong><p>There is no {starterIntro.target_class.toUpperCase()} citizen available to pair with yet. AREA will assign the introduction when one joins.</p></>:<><strong>{starterIntro.requester_id===user.id?"Your starting connection":"You are a starting connection"}</strong><p>{introOther?<>You are connected with <Link href={"/u/"+introOther.username}>@{introOther.username}</Link> ({introOther.display_name||"AREA citizen"}).</>: "Your starter connection has been assigned."}</p>{introOther&&<Link className="text-action" href={"/messages/"+introOther.username}>Open conversation ↗</Link>}</>}</section>}
  {penance&&<section className="penance-banner"><span className="mini-label">COMMUNITY PENANCE</span><strong>You are serving a one-day penance.</strong><p>Posting, replying and starting new Gbas Gbos callouts are paused until {new Date(penance.ends_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}. You can still read the street and take part in community votes.</p></section>}
  <div className="account-grid">
   <div className="account-main"><ProfileEditor userId={user.id} initialDisplayName={profile?.display_name||""} initialUsername={profile?.username||""} initialBio={profile?.bio||""}/></div>
   <aside className="account-side"><span className="mini-label">YOUR PLACE IN AREA</span><div className="account-class">{isAdmin?"ADMIN":profile?.area_class?.toUpperCase()||"UNCLASSIFIED"}{profile?.area_grade&&<small>{profile.area_grade}</small>}</div><p>Your name, your relationships and what you do here will shape your place in the street.</p>{gradePath.length>0&&<div className="class-progression-card"><span className="mini-label">YOUR CLASS LADDER</span><ol>{gradePath.map((grade,index)=><li className={grade===currentGrade?"current-grade":""} key={grade}><span>{index+1}</span><strong>{grade}</strong>{grade===currentGrade&&<small>CURRENT</small>}</li>)}</ol></div>}{promotion&&<div className="promotion-progress-card"><span className="mini-label">NEXT PROMOTION</span><div className="promotion-progress-title"><strong>{promotion.next_grade}</strong><b>{promotion.progress_percent}%</b></div><div className="promotion-progress-track"><span style={{width:promotion.progress_percent+"%"}}/></div><p>{promotion.is_paused?promotion.pause_reason:"Progress carries forward. Meaningful posts, replies, community recognition and reputation all count."}</p><div className="promotion-progress-stats"><span>{promotion.qualified_posts} posts</span><span>{promotion.qualified_replies} replies</span><span>{promotion.active_days} active days</span><span>{promotion.distinct_responders} people engaged</span><span>{promotion.achievements} marks</span><span>{promotion.educated_endorsements} educated reactions</span></div></div>}{perks&&<div className="class-perks-card"><span className="mini-label">CLASS + GRADE PRIVILEGES</span><div><strong>{effectiveCalloutLimit}</strong><span>callouts / day</span></div><div><strong>{effectiveEscalationLimit}</strong><span>paid escalations / day</span></div><div className="class-perk-breakdown"><span>Entry class allocation</span><b>{perks.daily_callout_limit??10} / {perks.daily_escalation_limit??2}</b></div><div className="class-perk-breakdown"><span>Earned from grade</span><b>+{gradeCalloutBonus} / +{gradeEscalationBonus}</b></div><p className="class-perk-note">Promotions add operating capacity on top of your class allocation. Paid entry and AC purchases do not advance your grade.</p></div>}<Link className="text-action" href="/leaderboard">View street standing ↗</Link><div className="account-stat"><span>NOTIFICATIONS</span><strong>{unread} unread</strong></div></aside>
  </div>
  <NotificationPreferences userId={user.id} initial={{social_enabled:notificationPreferences?.social_enabled??true,arguments_enabled:notificationPreferences?.arguments_enabled??true,community_enabled:notificationPreferences?.community_enabled??true,chronicle_enabled:notificationPreferences?.chronicle_enabled??true,connections_enabled:notificationPreferences?.connections_enabled??true}} />
  <DeleteAccountPanel email={user.email||""} />
  <section className="panel account-panel notifications-panel" id="notifications">
   <div className="notifications-heading"><h2 className="heading">The postman</h2><div className="notifications-heading-actions"><span>{unread} unread</span>{unread>0&&<form action="/notifications/read-all" method="post"><button className="text-action" type="submit">Mark all read</button></form>}</div></div>
   {!items.length?<p className="notice">Nothing in the post yet. Replies, quotes, mentions and Gbas Gbos callouts will show up here.</p>:
    <div className="notification-list">{items.map(n=><article className={n.read_at?"notification-item":"notification-item unread"} key={n.id}>
     <div className="notification-copy"><div className="notification-type">{n.notification_type==="argument_invitation"?"Gbas Gbos callout":n.notification_type==="community_case_opened"?"Community case opened":n.notification_type==="community_case_resolved"?"Community case resolved":n.notification_type==="starter_introduction"?"Starter connection":n.notification_type==="community_invite_accepted"?"Invitation accepted":n.notification_type==="event_rsvp"?"Gathering RSVP":n.notification_type==="event_update"?"Gathering updated":n.notification_type==="event_cancelled"?"Gathering cancelled":n.notification_type==="event_reminder"?"Gathering reminder":n.notification_type==="community_join_request"?"Community join request":n.notification_type==="community_join_approved"?"Community access approved":n.notification_type==="community_join_rejected"?"Community access declined":n.notification_type==="argument_response"?"Gbas Gbos response":n.notification_type==="argument_escalation"?"Gbas Gbos escalation":n.notification_type==="escalation_response"?"Gbas Gbos escalation response":n.notification_type.replaceAll("_"," ")}</div><p>{n.message}</p><time>{new Date(n.created_at).toLocaleString()}</time></div>
     <div className="notification-actions">{n.challenge_id&&(n.notification_type.startsWith("argument_")||n.notification_type==="escalation_response")&&<Link className="text-action" href={"/gbas-gbos#challenge-"+n.challenge_id}>Open callout in Gbas Gbos ↗</Link>}{n.post_id&&<Link className="text-action" href={"/p/"+n.post_id}>{n.challenge_id?"Open full conversation":"Open conversation"} ↗</Link>}{n.event_id&&(n.notification_type==="event_rsvp"||n.notification_type==="event_update"||n.notification_type==="event_cancelled"||n.notification_type==="event_reminder")&&<Link className="text-action" href={"/events#event-"+n.event_id}>Open gathering ↗</Link>}{n.community_id&&communitySlugs.get(n.community_id)&&<Link className="text-action" href={"/society/"+encodeURIComponent(communitySlugs.get(n.community_id)!)+(n.notification_type==="community_join_request"?"#join-requests":"")}>{n.notification_type==="community_join_request"?"Review join request ↗":n.notification_type==="community_invite_accepted"?"Welcome new member ↗":"Open community ↗"}</Link>}{(n.notification_type==="community_case_opened"||n.notification_type==="community_case_resolved")&&n.community_case_id&&<Link className="text-action" href={"/wolves#case-"+n.community_case_id}>Open community case</Link>}{n.notification_type==="chronicle_outcome"&&n.chronicle_entry_id&&<Link className="text-action" href={"/chronicle#chronicle-"+n.chronicle_entry_id}>Read the Chronicle outcome ↗</Link>}{n.notification_type==="starter_introduction"&&<Link className="text-action" href="/account#starter-introduction">View introduction ↗</Link>}{n.notification_type==="direct_message"&&n.actor_id&&actorNames.get(n.actor_id)&&<Link className="text-action" href={"/messages/"+encodeURIComponent(actorNames.get(n.actor_id)!)}>Open private chat</Link>}{!n.read_at&&<form action="/notifications/read" method="post"><input type="hidden" name="notification_id" value={n.id}/><button className="text-action" type="submit">Mark read</button></form>}</div>
    </article>)}</div>}
  </section>
 </main>;
}
