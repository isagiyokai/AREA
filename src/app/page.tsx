import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Feed from "@/components/feed";
import { getAreaBlockedUserIds } from "@/lib/area-blocks";
import { isExpectedNoSessionError } from "@/lib/area-load-error";

export const dynamic = "force-dynamic";
type FeedPost={id:string;content:string;created_at:string;author_id:string;quoted_post_id:string|null;profiles:{username:string;display_name:string;area_class:string|null}[];quoted_post?:{id:string;content:string;created_at:string;author_id:string;profiles:{username:string;display_name:string;area_class:string|null}[]}|null;reposted_by:{username:string;display_name:string;area_class:string|null}[]|null;reposted_at:string|null};
type RepostRow={post_id:string;user_id:string;created_at:string;profiles:{username:string;display_name:string;area_class:string|null}[]|{username:string;display_name:string;area_class:string|null}|null};
const profileOne=(v:RepostRow["profiles"])=>Array.isArray(v)?v[0]??null:v;
type PromotionProgress={current_grade:string;next_grade:string;qualified_posts:number;qualified_replies:number;distinct_responders:number;active_days:number;achievements:number;educated_endorsements:number;progress_percent:number;is_paused:boolean;pause_reason:string|null};
type StreetPulse={post_id:string;reply_count:number;reaction_count:number;last_activity_at:string};
type OpenHangout={id:string;title:string;starts_at:string;location_label:string;creator:{username:string;display_name:string}|null;going_count:number};
type ReturnEvent={id:string;title:string;starts_at:string;location_label:string};
type LiveArgument={challenge_id:string;post_id:string;content:string;challenge_status:string;intensity:number;created_at:string;author_username:string;author_display_name:string};

export default async function Home() {
 const supabase=await createClient();
 let posts: FeedPost[]=[];
 let followingPosts: FeedPost[]=[];
 let signedIn=false;
 let currentUserId:string|null=null;
 let blockedUserIds:string[]=[];
 let unreadCount=0;
 let isAreaAdmin=false;
 let citizenGrade:string|null=null;
 let citizenClass:string|null=null;
 let promotionProgress:PromotionProgress|null=null;
 let hasActiveTerritories:boolean|null=null;
 let streetPulse:StreetPulse[]=[];
 let openHangouts:OpenHangout[]=[];
 let returnEvents:ReturnEvent[]=[];
 let liveArguments:LiveArgument[]=[];
 const loadIssues:string[]=[];
 const noteLoadIssue=(error:{message?:string}|null|undefined,label:string)=>{if(!error)return;console.error("AREA "+label+" query failed:",error.message);loadIssues.push(label);};
 let blockReadFailed=false;
 if(supabase){
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError&&!isExpectedNoSessionError(authError)){blockReadFailed=true;noteLoadIssue(authError,"session");}
  signedIn=!!user;
  currentUserId=user?.id??null;
  if(user){
   const {data:adminStatus,error:adminStatusError}=await supabase.rpc("is_area_admin");
   noteLoadIssue(adminStatusError,"owner status");
   isAreaAdmin=!!adminStatus;
   if(!adminStatusError&&!isAreaAdmin){
    const {data:entryProfile,error:entryProfileError}=await supabase.from("profiles").select("area_entry_tier,area_class,area_grade").eq("id",user.id).maybeSingle();
    noteLoadIssue(entryProfileError,"citizen entry");
    if(!entryProfileError&&!entryProfile?.area_entry_tier)redirect("/entry");
    citizenGrade=entryProfile?.area_grade??null;
    citizenClass=entryProfile?.area_class??null;
    const [{data:activeTerritory,error:activeTerritoryError},{count:activeTerritoryCount,error:activeTerritoryCountError}]=await Promise.all([
     supabase.from("agbero_memberships").select("id").eq("citizen_id",user.id).eq("status","inside").maybeSingle(),
     supabase.from("agbero_territories").select("id",{count:"exact",head:true}).eq("active",true)
    ]);
    noteLoadIssue(activeTerritoryError,"territory membership");
    noteLoadIssue(activeTerritoryCountError,"territory availability");
    hasActiveTerritories=activeTerritoryCount===null?null:activeTerritoryCount>0;
    if(!activeTerritoryError&&!activeTerritoryCountError&&!activeTerritory&&(activeTerritoryCount??0)>0)redirect("/territories");
    const {data:progress,error:progressError}=await supabase.from("area_grade_promotion_progress").select("current_grade,next_grade,qualified_posts,qualified_replies,distinct_responders,active_days,achievements,educated_endorsements,progress_percent,is_paused,pause_reason").eq("user_id",user.id).maybeSingle();
    noteLoadIssue(progressError,"grade progress");
    promotionProgress=(progress??null) as PromotionProgress|null;
   }
  }
  if(user){const blockList=await getAreaBlockedUserIds(supabase,user.id);if(blockList.error){blockReadFailed=true;noteLoadIssue(blockList.error,"block preferences");}else blockedUserIds=blockList.blockedUserIds;}
  const blockedSet=new Set(blockedUserIds);
  const {data:postData,error:postError}=await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").is("community_id",null).order("created_at",{ascending:false}).limit(40);
  noteLoadIssue(postError,"Street feed");
  if(postData)posts=postData.filter(post=>!blockedSet.has(post.author_id)).map(post=>({...post,reposted_by:null,reposted_at:null})) as typeof posts;
  const {data:streetRepostRows,error:streetRepostError}=await supabase.from("post_reposts").select("post_id,user_id,created_at,profiles!post_reposts_user_id_fkey(username,display_name,area_class)").order("created_at",{ascending:false}).limit(30);
  noteLoadIssue(streetRepostError,"Street reposts");
  const visibleStreetReposts=((streetRepostRows??[]) as unknown as RepostRow[]).filter(row=>!blockedSet.has(row.user_id));
  const streetRepostIds=Array.from(new Set(visibleStreetReposts.map(row=>row.post_id)));
  if(streetRepostIds.length){
   const {data:repostedPosts,error:repostedPostsError}=await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("id",streetRepostIds).is("community_id",null);
   noteLoadIssue(repostedPostsError,"reposted conversations");
   const byId=new Map(posts.map(post=>[post.id,post]));for(const post of (repostedPosts??[]) as unknown as FeedPost[]){if(!blockedSet.has(post.author_id)&&!byId.has(post.id))byId.set(post.id,{...post,reposted_by:null,reposted_at:null});}
   const latest=new Map<string,RepostRow>();for(const row of visibleStreetReposts){if(!latest.has(row.post_id))latest.set(row.post_id,row);}
   posts=[...byId.values()].map(post=>{const row=latest.get(post.id);return row?{...post,reposted_by:profileOne(row.profiles)?[profileOne(row.profiles)!]:null,reposted_at:row.created_at}:post;}).sort((a,b)=>Date.parse(b.reposted_at??b.created_at)-Date.parse(a.reposted_at??a.created_at)).slice(0,40);
  }
  const unreadQuery=user
   ?supabase.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_id",user.id).is("read_at",null)
   :Promise.resolve({count:0,data:null,error:null});
  const followsQuery=user
   ?supabase.from("follows").select("followed_id").eq("follower_id",user.id)
   :Promise.resolve({data:[],error:null});
  const [unread,followRows]=await Promise.all([unreadQuery,followsQuery]);
  noteLoadIssue(unread.error,"unread notifications");
  noteLoadIssue(followRows.error,"followed citizens");
  unreadCount=unread.error?0:(unread.count??0);
  if(user){
   const circleAuthors=[user.id,...(followRows.data??[]).map(row=>row.followed_id)];
   const {data:circleData,error:circleDataError}=await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("author_id",circleAuthors).is("community_id",null).order("created_at",{ascending:false}).limit(40);
   noteLoadIssue(circleDataError,"Following feed");
   if(circleData)followingPosts=circleData.filter(post=>!blockedSet.has(post.author_id)).map(post=>({...post,reposted_by:null,reposted_at:null})) as typeof posts;
   const {data:circleRepostRows,error:circleRepostError}=await supabase.from("post_reposts").select("post_id,user_id,created_at,profiles!post_reposts_user_id_fkey(username,display_name,area_class)").in("user_id",circleAuthors).order("created_at",{ascending:false}).limit(30);
   noteLoadIssue(circleRepostError,"Following reposts");
   const visibleCircleReposts=((circleRepostRows??[]) as unknown as RepostRow[]).filter(row=>!blockedSet.has(row.user_id));
   const circleRepostIds=Array.from(new Set(visibleCircleReposts.map(row=>row.post_id)));
   if(circleRepostIds.length){
    const {data:repostedPosts,error:circleRepostedPostsError}=await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("id",circleRepostIds).is("community_id",null);
    noteLoadIssue(circleRepostedPostsError,"Following reposted conversations");
    const byId=new Map(followingPosts.map(post=>[post.id,post]));for(const post of (repostedPosts??[]) as unknown as FeedPost[]){if(!blockedSet.has(post.author_id)&&!byId.has(post.id))byId.set(post.id,{...post,reposted_by:null,reposted_at:null});}
    const latest=new Map<string,RepostRow>();for(const row of visibleCircleReposts){if(!latest.has(row.post_id))latest.set(row.post_id,row);}
    followingPosts=[...byId.values()].map(post=>{const row=latest.get(post.id);return row?{...post,reposted_by:profileOne(row.profiles)?[profileOne(row.profiles)!]:null,reposted_at:row.created_at}:post;}).sort((a,b)=>Date.parse(b.reposted_at??b.created_at)-Date.parse(a.reposted_at??a.created_at)).slice(0,40);
   }
  }
  if(posts.length){
   const {data:pulseRows,error:pulseError}=await supabase.rpc("get_area_street_pulse",{p_post_ids:posts.map(post=>post.id),p_limit:3});
   if(pulseError)noteLoadIssue(pulseError,"Street pulse");
   else streetPulse=((pulseRows??[]) as StreetPulse[]).filter(row=>posts.some(post=>post.id===row.post_id&&!blockedSet.has(post.author_id)));
  }
  const now = new Date().toISOString();
  const [hangoutRows, argumentRows, eventCountRows] = await Promise.all([
   supabase.from("area_events").select("id,title,starts_at,location_label,creator:profiles!area_events_created_by_fkey(username,display_name)").eq("event_type","hangout").is("community_id",null).is("cancelled_at",null).gte("starts_at",now).order("starts_at",{ascending:true}).limit(3),
   supabase.rpc("get_area_active_arguments"),
   supabase.rpc("get_area_event_counts")
  ]);
  noteLoadIssue(hangoutRows.error,"open gatherings");
  noteLoadIssue(argumentRows.error,"active arguments");
  noteLoadIssue(eventCountRows.error,"gathering counts");
  const counts = new Map(((eventCountRows.data??[]) as {event_id:string;going_count:number}[]).map(row=>[row.event_id,Number(row.going_count)]));
  openHangouts = ((hangoutRows.data??[]) as unknown as Array<Omit<OpenHangout,"creator"|"going_count">&{creator:OpenHangout["creator"]|OpenHangout["creator"][]}>)
   .map(event=>({...event,creator:Array.isArray(event.creator)?event.creator[0]??null:event.creator,going_count:counts.get(event.id)??0}));
  if(argumentRows.error) console.error("AREA live argument query failed:",argumentRows.error.message);
  liveArguments = (argumentRows.data??[]) as LiveArgument[];
  if(user){
   const {data:myRsvps,error:rsvpError}=await supabase.from("area_event_rsvps").select("event_id").eq("user_id",user.id).eq("status","going");
   noteLoadIssue(rsvpError,"your event commitments");
   const eventIds=(myRsvps??[]).map(row=>row.event_id);
   if(eventIds.length){
    const {data:myEvents,error:myEventsError}=await supabase.from("area_events").select("id,title,starts_at,location_label").in("id",eventIds).gte("starts_at",now).is("cancelled_at",null).order("starts_at",{ascending:true}).limit(3);
    noteLoadIssue(myEventsError,"your upcoming gatherings");
    returnEvents=(myEvents??[]) as ReturnEvent[];
   }
  }
  const quoteIds=Array.from(new Set([...posts,...followingPosts].flatMap(p=>p.quoted_post_id?[p.quoted_post_id]:[])));
  if(quoteIds.length){
   const {data:quoteRows,error:quoteError}=await supabase.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("id",quoteIds);
   noteLoadIssue(quoteError,"quoted conversations");
   const quoteMap=new Map((quoteRows??[]).map(q=>[q.id,q]));
   posts=posts.map(p=>({...p,quoted_post:p.quoted_post_id?quoteMap.get(p.quoted_post_id)??null:null}));
   followingPosts=followingPosts.map(p=>({...p,quoted_post:p.quoted_post_id?quoteMap.get(p.quoted_post_id)??null:null}));
  }
 }
 if(blockReadFailed){posts=[];followingPosts=[];liveArguments=[];openHangouts=[];returnEvents=[];streetPulse=[];}
 const initialLoadError=loadIssues.length?blockReadFailed?"We couldn't verify your session or block settings, so the Street is paused until you refresh. Your settings have not been changed.":"Some parts of the Street couldn't be loaded. Refresh to try again.":null;
 return <main className="shell">
  <section className="front-note">
   <div className="front-copy">
    <div className="eyebrow"><span className="live-dot"/> A Nigerian digital society</div>
    <h1>No be only you<br/>dey this <em>country.</em></h1>
    <p>One place for the gist, the arguments, the friendships and everything in between. Pull up. Your people dey here.</p>
   </div>
   <div className="front-aside">
    <span className="front-aside-label">THE AREA MOTTO</span>
    <p>Everybody get mouth.<br/>Everybody get matter.</p>
    <span className="front-aside-mark">AREA / 001</span>
   </div>
  </section>
  <div className="section-rule"><span>THE STREET</span><span>OPEN TO EVERYBODY</span></div>
  <section className="layout" id="feed">
   <aside className="left">
    <div className="rail-block">
     <h2 className="rail-title">Find your way</h2>
     <a className="rail-link rail-active" href="#feed"><span>01</span> The street</a>
     <Link className="rail-link" href="/gbas-gbos"><span>02</span> Gbas Gbos</Link>
     <Link className="rail-link" href="/explore"><span>03</span> Explore</Link>
     <Link className="rail-link" href="/leaderboard"><span>04</span> Street leaderboard</Link>
     <Link className="rail-link" href="/wolves"><span>05</span> Community court</Link>
     {signedIn&&<Link className="rail-link" href="/bookmarks"><span>06</span> Saved posts</Link>}{signedIn&&<Link className="rail-link" href="/messages"><span>07</span> Private messages</Link>}{signedIn&&<Link className="rail-link" href="/wallet"><span>08</span> AC Wallet</Link>}
     <Link className="rail-link" href="/market"><span>{signedIn?"09":"06"}</span> AREA Market</Link>
     <Link className="rail-link" href="/territories"><span>{signedIn?"10":"07"}</span> Territories</Link>
     <Link className="rail-link" href="/society"><span>{signedIn?"11":"08"}</span> Society</Link>
     <Link className="rail-link" href="/events"><span>{signedIn?"12":"09"}</span> Events</Link>
     <Link className="rail-link" href="/chronicle"><span>{signedIn?"13":"10"}</span> Living Chronicle</Link>
    </div>
    {signedIn ? isAreaAdmin ? <div className="rail-block start-block">
     <span className="mini-label">AREA / OWNER</span>
     <h2>The whole society, in your hands.</h2>
     <p>Review the live system, treasury, citizen cases and launch readiness from the owner console.</p>
     <Link className="rail-next-link" href="/fsocietyelliot">Open owner console ↗</Link>
    </div> : <div className="rail-block start-block rail-next-move">
     <span className="mini-label">YOUR NEXT MOVE</span>
     {hasActiveTerritories===false ? <>
      <span className="mini-label">THE FIRST CORNER</span>
      <h2>There is no territory yet.</h2>
      <p>Every society needs somewhere to gather. Establish the first corner, give it a name and start with open, free passage. You can still post and meet people before you found it.</p>
      <Link className="rail-next-link" href="/territories">Found the first territory ↗</Link>
      <Link className="rail-next-secondary" href="#feed">Make your first mark ↗</Link>
     </> : promotionProgress ? <>
      <span className="rail-current-grade">CURRENT GRADE / {promotionProgress.current_grade.toUpperCase()}</span>
      <h2>{promotionProgress.next_grade}</h2>
      <div className="rail-progress-head"><span>GRADE PROGRESS</span><strong>{promotionProgress.progress_percent}%</strong></div>
      <div className="rail-progress-track" role="progressbar" aria-label="Progress toward next grade" aria-valuemin={0} aria-valuemax={100} aria-valuenow={promotionProgress.progress_percent}><span style={{width:Math.max(0,Math.min(100,promotionProgress.progress_percent))+"%"}}/></div>
      <div className="rail-progress-signals"><span>{promotionProgress.qualified_posts} meaningful posts</span><span>{promotionProgress.qualified_replies} useful replies</span><span>{promotionProgress.distinct_responders} people drawn in</span><span>{promotionProgress.active_days} active days</span><span>{promotionProgress.achievements} earned marks</span><span>{promotionProgress.educated_endorsements} educated endorsements</span></div>
      {promotionProgress.is_paused && <p className="rail-progress-paused">{promotionProgress.pause_reason||"Promotion is paused for now."}</p>}
     </> : citizenGrade ? <>
      <span className="rail-current-grade">CURRENT GRADE / {citizenGrade.toUpperCase()}</span>
      <h2>Keep shaping the street.</h2>
      <p>Your {citizenClass?.toUpperCase()||"AREA"} standing is intact. Your next milestone will appear here when one is available. AC cannot buy grade progression.</p>
     </> : <>
      <h2>Make your first mark.</h2>
      <p>Your grade grows through meaningful posts, useful replies and real people joining the conversation. AC cannot buy this progress.</p>
     </>}
     <Link className="rail-next-link" href="#feed">Go to the street ↗</Link>
     <Link className="rail-next-secondary" href="/leaderboard">See the standings ↗</Link>
    </div> : <div className="rail-block start-block">
     <span className="mini-label">NEW AROUND HERE?</span>
     <h2>Your start is yours.</h2>
     <p>Answer a few quick questions, awaken an ability, then let one fair roll decide your starting class.</p>
     <Link className="entry-stamp" href="/signup">ROLL YOUR START ↗</Link>
    </div>}
   </aside>
   <div className="feed-column"><Feed initialPosts={posts} initialFollowingPosts={followingPosts} signedIn={signedIn} currentUserId={currentUserId} blockedUserIds={blockedUserIds} loadFallback={!blockReadFailed} initialLoadError={initialLoadError} feedUnavailable={blockReadFailed}/></div>
   <aside className="right">
    <div className="rail-block street-pulse-block">
     <div className="street-pulse-heading"><span className="mini-label">STREET PULSE</span><span className="street-pulse-window">LAST 48 HOURS</span></div>
     <h2>Where the gist is moving.</h2>
     {streetPulse.length ? <div className="street-pulse-list" aria-label="Most active public conversations from the last 48 hours">
      {streetPulse.map(signal=>{const post=posts.find(item=>item.id===signal.post_id);if(!post)return null;const author=post.profiles?.[0];return <Link className="street-pulse-item" href={"#post-"+post.id} key={post.id}>
       <span className="street-pulse-author">@{author?.username||"citizen"}</span>
       <p className="street-pulse-copy">{post.content.length>104?post.content.slice(0,104).trimEnd()+"…":post.content}</p>
       <small className="street-pulse-counts">{signal.reply_count} {signal.reply_count===1?"reply":"replies"} · {signal.reaction_count} {signal.reaction_count===1?"reaction":"reactions"}</small>
      </Link>;})}
     </div> : <p className="street-pulse-empty">The Street is quiet right now. Start a conversation worth joining.</p>}
     <Link className="rail-next-link" href="#feed">Open the Street ↗</Link>
    </div>
    <div className="rail-block open-invites-block">
     <div className="street-pulse-heading"><span className="mini-label">OPEN INVITES</span><Link className="talk-count" href="/events">ALL EVENTS ↗</Link></div>
     <h2>Don't just scroll. Show up.</h2>
     {openHangouts.length ? <div className="open-invite-list">
      {openHangouts.map(event=><Link className="open-invite-item" href={"/events#event-"+event.id} key={event.id}>
       <span className="open-invite-time">{new Date(event.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos",weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</span>
       <strong>{event.title}</strong>
       <small>{event.location_label||"Meeting point to be agreed"} · {event.going_count} going</small>
       {event.creator?.username&&<span className="open-invite-host">Hosted by @{event.creator.username}</span>}
      </Link>)}
     </div> : <p className="street-pulse-empty">No open hangouts on the calendar yet. Be the person who starts the first one.</p>}
     <Link className="rail-next-link" href="/events">Start a picnic, food run or hangout ↗</Link>
    </div>
    {signedIn&&<div className="rail-block return-path-block">
     <div className="street-pulse-heading"><span className="mini-label">YOUR OPEN THREADS</span><Link className="talk-count" href="/notifications">YOUR SIGNALS ↗</Link></div>
     <h2>Keep your word. Keep your people.</h2>
     {returnEvents.length>0?<div className="open-invite-list">{returnEvents.map(event=><Link className="open-invite-item" href={"/events#event-"+event.id} key={event.id}>
      <span className="open-invite-time">YOU SAID YOU'RE GOING</span><strong>{event.title}</strong>
      <small>{new Date(event.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos",weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · {event.location_label||"Meeting point to be agreed"}</small>
     </Link>)}</div>:<p className="street-pulse-empty">No upcoming gathering you have committed to yet. Find one worth showing up for—or start it yourself.</p>}
     {unreadCount>0?<Link className="rail-next-link" href="/notifications">{unreadCount} unread {unreadCount===1?"signal":"signals"} need your attention ↗</Link>:<Link className="rail-next-link" href="/events">Find your next gathering ↗</Link>}
    </div>}
    <div className="talk-panel" id="talking-points">
     <div className="talk-heading"><span className="mini-label">GBAS GBOS / LIVE</span><Link className="talk-count" href="/gbas-gbos">ENTER THE RING ↗</Link></div>
     <h2>Arguments in motion.</h2>
     {liveArguments.length ? <div className="live-argument-list">
      {liveArguments.map((argument,index)=><Link className="talk-item" href="/gbas-gbos" key={argument.challenge_id}>
       <span>{String(index+1).padStart(2,"0")} / {argument.challenge_status==="active"?"ACTIVE EXCHANGE":"AWAITING RESPONSE"}</span>
       <strong>{argument.content}</strong>
       <small>Started by @{argument.author_username} · Follow the exchange ↗</small>
      </Link>)}
     </div> : <p className="street-pulse-empty">No public exchange is active right now. Put a claim on the table and give the Street something real to discuss.</p>}
     <Link className="rail-next-link" href="/gbas-gbos">Start a Gbas Gbos ↗</Link>
    </div>
    <div className="right-note"><span className="mini-label">A SMALL REMINDER</span><p>Talk your talk. Disagree well. You can always leave a conversation that has gone too far.</p></div>
    <div className="right-signoff">Made of people.<br/>Not perfect people.</div>
   </aside>
  </section>
  <footer className="site-footer"><span>AREA © 2026</span><span>A Nigerian digital society.</span><Link href="/signup">Come inside ↗</Link></footer>
 </main>;
}