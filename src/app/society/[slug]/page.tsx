import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Feed from "@/components/feed";
import { getAreaBlockedUserIds } from "@/lib/area-blocks";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";
import CommunityMembershipButton from "@/components/community-membership-button";
import CommunityMembersPanel from "@/components/community-members-panel";
import CommunityOwnerPanel from "@/components/community-owner-panel";
import CommunityModerationPanel from "@/components/community-moderation-panel";
import CommunityJoinRequestsPanel from "@/components/community-join-requests-panel";
export const dynamic="force-dynamic";
type Community={id:string;name:string;slug:string;description:string;rules:string;access_mode:"open"|"approval"|"invite_only";created_by:string;created_at:string;creator:{username:string;display_name:string}|{username:string;display_name:string}[]|null};
type Post={id:string;content:string;created_at:string;author_id:string;quoted_post_id:string|null;profiles:{username:string;display_name:string;area_class:string|null}[];quoted_post?:{id:string;content:string;created_at:string;author_id:string;profiles:{username:string;display_name:string;area_class:string|null}[]}|null};
export default async function CommunityPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;const supabase=await createClient();let userId:string|null=null;let userReadFailed=false;
 if(supabase){const {data:{user},error:authError}=await supabase.auth.getUser();if(authError&&!isExpectedNoSessionError(authError))userReadFailed=true;userId=user?.id??null;}
 if(!supabase)throw new Error("We couldn't connect to this community. Refresh to try again.");
 const {data:raw,error:communityError}=await supabase.from("area_communities").select("id,name,slug,description,rules,access_mode,created_by,created_at,creator:profiles!area_communities_created_by_fkey(username,display_name)").eq("slug",slug).maybeSingle();
 throwAreaLoadError(communityError,"community details");
 if(!raw)notFound();const community=raw as unknown as Community;
 const {data:communityCounts,error:communityCountsError}=await supabase.rpc("get_area_community_counts");throwAreaLoadError(communityCountsError,"community membership counts");type CommunityCountRow={community_id:string;member_count:number};const communityCountRows=(communityCounts??[]) as CommunityCountRow[];const memberCount=Number(communityCountRows.find((row:CommunityCountRow)=>row.community_id===community.id)?.member_count??0);let isMember=false;let role:string|null=null;
 if(userId){const {data:membership,error:membershipError}=await supabase.from("area_community_members").select("role").eq("community_id",community.id).eq("user_id",userId).maybeSingle();throwAreaLoadError(membershipError,"your community membership");isMember=!!membership;role=membership?.role??null;}
 let blockedUserIds:string[]=[];let blockReadFailed=userReadFailed;if(userId&&!blockReadFailed){const blockList=await getAreaBlockedUserIds(supabase,userId);if(blockList.error)blockReadFailed=true;else blockedUserIds=blockList.blockedUserIds;}
 const {data:postRows,error:postRowsError}=blockReadFailed?{data:[],error:null}:await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").eq("community_id",community.id).order("created_at",{ascending:false}).limit(40);
 throwAreaLoadError(postRowsError,"community posts");
 let posts=(postRows??[]).filter(p=>!blockedUserIds.includes(p.author_id)) as unknown as Post[];
 const quoteIds=Array.from(new Set(posts.flatMap(p=>p.quoted_post_id?[p.quoted_post_id]:[])));
 if(quoteIds.length){const {data:quotes,error:quotesError}=await supabase.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("id",quoteIds);throwAreaLoadError(quotesError,"quoted community posts");const map=new Map((quotes??[]).map(q=>[q.id,q]));posts=posts.map(p=>({...p,quoted_post:p.quoted_post_id?map.get(p.quoted_post_id)??null:null}));}
 const creator=Array.isArray(community.creator)?community.creator[0]??null:community.creator;
 return <main className="shell society-shell"><section className="society-community-masthead"><Link className="society-back" href="/society">← All communities</Link><span className="eyebrow">AREA / SOCIETY / {community.slug.toUpperCase()}</span><h1>{community.name}</h1><p>{community.description||"A place for citizens who share this interest."}</p><div className="society-community-meta"><span>{memberCount.toLocaleString("en-NG")} MEMBERS</span><span>Founded by {creator?.display_name||creator?.username||"AREA citizen"}</span><span>/{community.slug}</span></div><CommunityMembershipButton communityId={community.id} isMember={isMember} isOwner={role==="owner"} signedIn={!!userId} accessMode={community.access_mode||"open"}/></section>
 {role==="owner"&&<CommunityOwnerPanel communityId={community.id} initialName={community.name} initialDescription={community.description} initialRules={community.rules||""} initialAccessMode={community.access_mode||"open"}/>}
 {(role==="owner"||role==="moderator")&&<CommunityModerationPanel communityId={community.id}/>}
 {role==="moderator"&&<CommunityJoinRequestsPanel communityId={community.id}/>}
 {isMember&&<CommunityMembersPanel communityId={community.id} isOwner={role==="owner"} isModerator={role==="moderator"}/>}
 {community.rules&&<section style={{margin:"18px 0",padding:"15px 17px",borderLeft:"2px solid var(--accent)",background:"var(--paper)"}}><span className="mini-label">COMMUNITY CHARTER</span><h2 style={{font:"700 19px Georgia,serif",margin:"7px 0 9px"}}>The rules of this corner</h2><p style={{whiteSpace:"pre-wrap",font:"12px/1.7 Arial,sans-serif",color:"var(--muted)",margin:0}}>{community.rules}</p></section>}
 <div className="section-rule"><span>COMMUNITY CONVERSATION</span><span>{isMember?"MEMBER ACCESS":"PUBLIC PREVIEW"}</span></div>
 {!isMember&&<div className="society-join-note"><strong>{community.access_mode==="invite_only"?"This corner is private.":"You are looking at the public side of this corner."}</strong><p>{community.access_mode==="invite_only"?"Only members can read its conversations. Use a valid invitation link to enter.":"Join the community to publish, reply and take part in its conversations."}</p></div>}
 <section className="society-community-feed"><Feed initialPosts={posts} initialFollowingPosts={[]} signedIn={!!userId&&isMember} currentUserId={!!userId&&isMember?userId:null} blockedUserIds={blockedUserIds} loadFallback={!blockReadFailed} initialLoadError={blockReadFailed?"We couldn't verify your block settings, so this community feed is paused. Refresh to try again.":null} feedUnavailable={blockReadFailed} communityId={community.id} streamTitle={community.name} emptyMessage="The conversation hasn't started yet. Be the first to bring something to the table."/></section>
 <footer className="site-footer"><span>AREA / SOCIETY</span><span>Different corners. One society.</span><Link href="/society">All communities ↗</Link></footer></main>;
}
