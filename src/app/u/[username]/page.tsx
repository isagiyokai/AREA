import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import FollowButton from "@/components/follow-button";
import ReportCitizen from "@/components/report-citizen";
import BlockCitizen from "@/components/block-citizen";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";

type Profile={
 id:string;
 username:string;
 display_name:string;
 bio:string|null;
 area_class:string|null;area_grade?:string|null;
 created_at:string;
};

export const dynamic="force-dynamic";

export default async function CitizenPage({params}:{params:Promise<{username:string}>}){
 const {username}=await params;
 const supabase=await createClient();
 if(!supabase)throw new Error("We couldn't connect to this citizen profile. Refresh to try again.");
 const {data:profile,error:profileError}=await supabase.from("profiles")
  .select("id,username,display_name,bio,area_class,area_grade,created_at")
  .eq("username",username.toLowerCase())
  .maybeSingle();
 throwAreaLoadError(profileError,"this citizen profile");
 if(!profile)notFound();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError&&!isExpectedNoSessionError(authError))throwAreaLoadError(authError,"your account session");
 const {data:isAdmin,error:adminError}=await supabase.rpc("is_area_admin_profile",{p_user_id:profile.id});
 throwAreaLoadError(adminError,"citizen administration status");
 const [{data:posts,count,error:postsError},{count:followers,error:followersError},{count:following,error:followingError},{data:followRow,error:followError},{data:standing,error:standingError},{data:reputation,error:reputationError},{data:achievements,error:achievementsError},{data:cosmetics,error:cosmeticsError}]=await Promise.all([
  supabase.from("posts")
  .select("id,content,created_at",{count:"exact"})
  .eq("author_id",profile.id)
  .order("created_at",{ascending:false})
  .limit(40),
  supabase.from("follows").select("follower_id",{count:"exact",head:true}).eq("followed_id",profile.id),
  supabase.from("follows").select("followed_id",{count:"exact",head:true}).eq("follower_id",profile.id),
  user&&user.id!==profile.id?supabase.from("follows").select("follower_id").eq("follower_id",user.id).eq("followed_id",profile.id).maybeSingle():Promise.resolve({data:null,error:null}),
  supabase.from("citizen_standing").select("standing_points,standing_title,standing_rank,posts,replies,replies_received,followers,yard_points,yard_title,yard_rank,callouts_started,callouts_received,yard_replies").eq("user_id",profile.id).maybeSingle(),
  supabase.from("citizen_reputation").select("reputation_score,upheld_cases,dismissed_cases,reputation_title").eq("user_id",profile.id).maybeSingle(),
  supabase.from("citizen_achievements").select("achievement_key,title,description,category,earned_at").eq("user_id",profile.id).order("earned_at",{ascending:true}),
  supabase.from("citizen_inventory").select("item_id").eq("user_id",profile.id).eq("equipped",true)
 ]);
 throwAreaLoadError(postsError,"this citizen's public posts");
 throwAreaLoadError(followersError,"this citizen's follower count");
 throwAreaLoadError(followingError,"this citizen's following count");
 throwAreaLoadError(followError,"your follow relationship");
 throwAreaLoadError(standingError,"citizen standing");
 throwAreaLoadError(reputationError,"citizen reputation");
 throwAreaLoadError(achievementsError,"earned achievements");
 throwAreaLoadError(cosmeticsError,"equipped cosmetics");
 const {data:influence,error:influenceError}=await supabase.from("area_citizen_influence").select("influence_points,influence_rank,influence_title,followers,distinct_responders,educated_endorsements,achievements").eq("user_id",profile.id).maybeSingle();
 throwAreaLoadError(influenceError,"citizen influence");
 const {data:relationshipRows,error:relationshipError}=user&&user.id!==profile.id?await supabase.rpc("get_area_profile_relationship_context",{p_profile_id:profile.id}):{data:[],error:null};
 throwAreaLoadError(relationshipError,"your shared social context");
 const relationship=relationshipRows?.[0]??null;
 const citizen=profile as Profile;
 const cosmeticIds=(cosmetics??[]).map(item=>item.item_id);
 const {data:cosmeticItems,error:cosmeticItemsError}=cosmeticIds.length?await supabase.from("area_market_items").select("name,slug,category").in("id",cosmeticIds):{data:[] as {name:string;slug:string;category:string}[],error:null};
 throwAreaLoadError(cosmeticItemsError,"cosmetic details");
 const equippedCosmetics=cosmeticItems??[];
 return <main className="shell citizen-shell">
  <header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><div className="account-top-links"><Link href="/">← The street</Link><Link href="/account">My account</Link><Link href="/market">Market</Link></div></header>
  <section className={"citizen-cover "+equippedCosmetics.map(item=>"cosmetic-"+item.slug).join(" ")}>
   <span className="mini-label">{isAdmin?"AREA ADMIN":citizen.area_class?"CITIZEN / "+citizen.area_class.toUpperCase()+(citizen.area_grade?" · "+citizen.area_grade.toUpperCase():""):"CITIZEN"}</span>
   <div className="citizen-identity">
    <div className="citizen-avatar">{citizen.display_name.slice(0,1).toUpperCase()}</div>
    <div><h1>{citizen.display_name} {isAdmin&&<span className="admin-profile-tag">ADMIN</span>}</h1><p>@{citizen.username}</p></div>
   </div>
   {equippedCosmetics.length>0&&<div className="citizen-cosmetics">{equippedCosmetics.map(item=><span className={"cosmetic-tag "+item.slug} key={item.slug}>{item.name}</span>)}</div>}
   <p className="citizen-bio">{citizen.bio||"No bio yet. Let the conversations do the talking."}</p>
   <div className="citizen-follow-row"><div className="citizen-meta"><span>IN AREA SINCE {new Date(citizen.created_at).toLocaleDateString("en-NG",{month:"short",year:"numeric"}).toUpperCase()}</span><span>{count??0} POSTS</span><span>{following??0} FOLLOWING</span><span>RANK #{standing?.standing_rank??"—"}</span></div><div className="citizen-actions">{user&&user.id!==citizen.id&&<Link className="btn primary" href={"/messages/"+encodeURIComponent(citizen.username)}>Message ↗</Link>}<FollowButton profileId={citizen.id} currentUserId={user?.id??null} initialFollowing={!!followRow} initialFollowers={followers??0}/>{user&&user.id!==citizen.id&&<ReportCitizen profileId={citizen.id} currentUserId={user.id}/>} {user&&user.id!==citizen.id&&<BlockCitizen profileId={citizen.id} currentUserId={user.id}/>}</div></div>
  </section>
  {user&&user.id!==citizen.id&&<section className="citizen-connection-context"><div className="citizen-connection-head"><span className="mini-label">SOCIAL CONTEXT / YOUR CONNECTION</span>{relationship?.profile_follows_viewer&&<strong>FOLLOWS YOU</strong>}</div><div className="citizen-connection-signals"><div><b>{relationship?.shared_connections??0}</b><span>SHARED CONNECTIONS</span></div><div><b>{relationship?.shared_communities??0}</b><span>SHARED COMMUNITIES</span></div><div><b>{relationship?.public_activity_14d??0}</b><span>PUBLIC ACTIVITY / 14 DAYS</span></div></div><p>Connection counts reflect shared follow relationships and communities you both belong to. Private community names are never exposed here.</p></section>}
  <section className="citizen-reputation"><div><span className="mini-label">COMMUNITY RECORD</span><strong>{reputation?.reputation_title??"Unjudged"}</strong><p>{reputation?.reputation_score??100} reputation · {reputation?.upheld_cases??0} upheld cases · {reputation?.dismissed_cases??0} dismissed</p></div><Link href="/wolves">Community court ↗</Link><small>Reputation reflects upheld community cases only. Reports alone do not lower a citizen’s standing.</small></section>
  <section className="citizen-standing"><div><span className="mini-label">STREET STANDING</span><strong>{standing?.standing_title??"New voice"}</strong><p>{standing?.standing_points??0} participation points · #{standing?.standing_rank??"—"} on the street</p></div><div className="standing-breakdown"><span>{standing?.replies??0} replies made</span><span>{standing?.replies_received??0} replies received</span><span>{standing?.followers??0} followers</span></div><small>Participation measure, not a judgement of anyone’s worth or the quality of their opinions.</small><div className="yard-standing"><span className="mini-label">GBAS GBOS / YARD STANDING</span><strong>{standing?.yard_title??"New to the yard"}</strong><p>{standing?.yard_points??0} yard points · #{standing?.yard_rank??"—"} in Gbas Gbos</p><small>{standing?.callouts_started??0} callouts started · {standing?.callouts_received??0} received · {standing?.yard_replies??0} replies in the yard</small></div></section>
  <section className="citizen-influence"><div><span className="mini-label">SOCIAL CAPITAL / EARNED INFLUENCE</span><strong>{influence?.influence_title??"Emerging voice"}</strong><p>{influence?.influence_points??0} influence points · #{influence?.influence_rank??"—"} across AREA</p></div><div className="citizen-influence-signals"><span>{influence?.followers??0} followers</span><span>{influence?.distinct_responders??0} distinct responders</span><span>{influence?.educated_endorsements??0} educated endorsers</span><span>{influence?.achievements??0} earned marks</span></div><small>Influence is calculated from reach, distinct participation, Educated recognition and earned achievements. It cannot be purchased with AC.</small></section>
  <section className="citizen-achievements">
   <div className="citizen-activity-head"><div><span className="mini-label">EARNED RECOGNITION</span><h2>Marks on the street</h2></div><span className="citizen-post-count">{achievements?.length??0} EARNED</span></div>
   {!achievements?.length?<p className="notice">No marks yet. Some things are earned over time, not bought.</p>:<div className="achievement-grid">{achievements.map(item=><article className="achievement-card" key={item.achievement_key}><span>{item.category}</span><strong>{item.title}</strong><p>{item.description}</p><small>Earned {new Date(item.earned_at).toLocaleDateString("en-NG",{month:"short",year:"numeric"})}</small></article>)}</div>}
  </section>
  <section className="citizen-activity">
   <div className="citizen-activity-head"><div><span className="mini-label">PUBLIC ACTIVITY</span><h2>What they've been saying</h2></div><span className="citizen-post-count">{count??0} total</span></div>
   {!posts?.length?<p className="notice">No posts yet. Everybody has a first word.</p>:posts.map(post=><article className="citizen-post" key={post.id}>
    <div className="citizen-post-date">{new Date(post.created_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</div>
    <p>{post.content}</p>
    <Link href={"/p/"+post.id} className="text-action">View conversation ↗</Link>
   </article>)}
   {count&&count>40?<p className="notice">Showing the latest 40 posts.</p>:null}
  </section>
  <footer className="site-footer"><span>AREA © 2026</span><span>A Nigerian digital society.</span><Link href="/">Back to the street ↗</Link></footer>
 </main>;
}