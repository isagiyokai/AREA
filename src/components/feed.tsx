"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionRegistry } from "@/lib/use-area-action-state";
import BlockCitizen from "@/components/block-citizen";
type Profile={username:string;display_name:string;area_class:string|null};
type Person={username:string;display_name:string};
type Post={id:string;content:string;created_at:string;author_id:string;community_id?:string|null;quoted_post_id?:string|null;profiles:Profile|Profile[]|null;quoted_post?:QuotePost|QuotePost[]|null;reposted_by?:Profile|Profile[]|null;reposted_at?:string|null};
type Reply={id:string;post_id:string;content:string;created_at:string;author_id:string;profiles:Profile|Profile[]|null};
type QuotePost={id:string;content:string;created_at:string;author_id:string;profiles:Profile|Profile[]|null};
type PollOption={id:string;option_text:string;position:number};
type PollVote={option_id:string;user_id:string};
type PollRow={id:string;post_id:string;ends_at:string|null;poll_options:PollOption[];poll_votes:PollVote[]};
type PollView={id:string;endsAt:string|null;options:PollOption[];counts:Record<string,number>;mine:string|null;total:number};
type PollVoteResult={option_id:string;vote_count:number|string;total_votes:number|string;mine:string|null};
type ReactionType="valid"|"cap"|"laugh"|"wahala"|"educated"|"na_lie";
type ReactionRow={post_id:string;user_id:string;reaction_type:ReactionType};
type RepostRow={post_id:string;user_id:string};
const reactionOptions:{type:ReactionType;label:string;symbol:string}[]=[{type:"valid",label:"Valid",symbol:"✓"},{type:"cap",label:"Cap",symbol:"🧢"},{type:"laugh",label:"Lmao",symbol:"😂"},{type:"wahala",label:"Wahala",symbol:"🔥"},{type:"educated",label:"Educated",symbol:"🎓"},{type:"na_lie",label:"Na Lie",symbol:"🐍"}];
type Challenge={id:string;post_id:string;challenger_id:string;challenged_id:string;winner_id?:string|null;resolution?:"conceded"|"walked_away"|null;intensity:1|2|3;status:"pending"|"active"|"declined"|"ended"|"expired";created_at:string;expires_at:string;challenger:Person|Person[]|null;challenged:Person|Person[]|null};
const levels:Record<number,string>={1:"Banter",2:"Heated",3:"Full wahala"};
const profileOf=(v:Profile|Profile[]|null):Profile|null=>Array.isArray(v)?v[0]??null:v;
const quoteOf=(v:QuotePost|QuotePost[]|null|undefined):QuotePost|null=>Array.isArray(v)?v[0]??null:v??null;
const personOf=(v:Person|Person[]|null):Person|null=>Array.isArray(v)?v[0]??null:v;
const when=(v:string)=>new Date(v).toLocaleString();
function renderStreetText(value:string){
 const nodes:ReactNode[]=[];
 const tokenPattern=/(^|[\s([{,;:!?])(@[a-z0-9_]{3,24}|#[a-z0-9_]{2,32})/gi;
 let cursor=0,match:RegExpExecArray|null,index=0;
 while((match=tokenPattern.exec(value))!==null){
  if(match.index>cursor)nodes.push(value.slice(cursor,match.index));
  nodes.push(match[1]);
  const token=match[2],key=index++;
  if(token.startsWith("@")){const username=token.slice(1).toLowerCase();nodes.push(<Link className="rich-mention" href={"/u/"+encodeURIComponent(username)} key={key}>{token}</Link>);}
  else{const tag=token.slice(1).toLowerCase();nodes.push(<Link className="rich-hashtag" href={"/explore?tag="+encodeURIComponent(tag)} key={key}>{token}</Link>);}
  cursor=match.index+match[0].length;
 }
 if(cursor<value.length)nodes.push(value.slice(cursor));
 return nodes;
}
export default function Feed({initialPosts,initialFollowingPosts,signedIn,currentUserId,blockedUserIds,loadFallback=true,emptyMessage,streamTitle,communityId=null,initialLoadError=null,feedUnavailable=false}:{initialPosts:Post[];initialFollowingPosts:Post[];signedIn:boolean;currentUserId:string|null;blockedUserIds:string[];loadFallback?:boolean;emptyMessage?:string;streamTitle?:string;communityId?:string|null;initialLoadError?:string|null;feedUnavailable?:boolean}){
 const router=useRouter();
 const [posts,setPosts]=useState(initialPosts),[followingPosts,setFollowingPosts]=useState(initialFollowingPosts),[activeStream,setActiveStream]=useState<"street"|"following">("street"),[content,setContent]=useState(""),[error,setError]=useState("");
 const [actionNotice,setActionNotice]=useState("");
  const [newStreetPosts,setNewStreetPosts]=useState(0);
 const [composeMode,setComposeMode]=useState<"post"|"poll">("post"),[pollOptions,setPollOptions]=useState(["",""]),[pollDuration,setPollDuration]=useState("3"),[quoteTarget,setQuoteTarget]=useState<Post|null>(null);
 const [pollData,setPollData]=useState<Record<string,PollView>>({}),[pollError,setPollError]=useState("");
 const actions=useAreaActionRegistry();
 const [feedLoading,setFeedLoading]=useState(initialPosts.length===0&&loadFallback);
 const [openPostId,setOpenPostId]=useState<string|null>(null),[replies,setReplies]=useState<Record<string,Reply[]>>({}),[drafts,setDrafts]=useState<Record<string,string>>({});
 const replyRequestIdsRef=useRef<Record<string,{content:string;requestId:string}>>({});
 const [loading,setLoading]=useState<string|null>(null),[errors,setErrors]=useState<Record<string,string>>({});
 const [challenges,setChallenges]=useState<Record<string,Challenge[]>>({}),[loaded,setLoaded]=useState<Record<string,boolean>>({});
 const [target,setTarget]=useState<{postId:string;userId:string;name:string}|null>(null);
 const [reactionData,setReactionData]=useState<Record<string,{counts:Record<ReactionType,number>;mine:ReactionType|null}>>({});const [reactionError,setReactionError]=useState("");
 const [economySettings,setEconomySettings]=useState<Record<string,number>>({});const [pendingEscalation,setPendingEscalation]=useState<{challengeId:string;postId:string;level:2|3}|null>(null);const [pendingResolution,setPendingResolution]=useState<{challengeId:string;postId:string;resolution:"conceded"|"walked_away"}|null>(null);
 const [clientNow,setClientNow]=useState<number|null>(null);
 useEffect(()=>{setClientNow(Date.now());},[]);

 useEffect(()=>{
  if(communityId)return;
  const sb=createClient();
  const channel=sb.channel("area-street-new-posts")
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"posts"},payload=>{
    const row=payload.new as {id:string;author_id:string;community_id:string|null};
    if(row.community_id===null&&row.author_id!==currentUserId)setNewStreetPosts(count=>count+1);
   }).subscribe();
  return()=>{void sb.removeChannel(channel);};
 },[communityId,currentUserId]);
 useEffect(()=>{let cancelled=false;const sb=createClient();void sb.from("area_economy_settings").select("setting_key,setting_value").then(({data,error})=>{if(cancelled||error)return;const next:Record<string,number>={};for(const row of data??[])next[row.setting_key]=Number(row.setting_value);setEconomySettings(next);});return()=>{cancelled=true;};},[]);
 const escalationCostLabel=(key:string)=>{const value=economySettings[key];const rate=economySettings.ac_per_ngn??0;return value!==undefined?" · "+new Intl.NumberFormat("en-NG").format(value)+" AC"+(rate>0?" (≈ ₦"+new Intl.NumberFormat("en-NG",{maximumFractionDigits:2}).format(value/rate)+")":""):" · price unavailable";};
 const escalationPrice=(level:2|3)=>economySettings[level===2?"gbas_gbos_level_2_cost_ac":"gbas_gbos_level_3_cost_ac"]??null;
 const [bookmarkData,setBookmarkData]=useState<Record<string,boolean>>({}),[bookmarkError,setBookmarkError]=useState("");
 const [repostData,setRepostData]=useState<Record<string,{count:number;mine:boolean}>>({}),[repostError,setRepostError]=useState("");
 const feedPostIdsKey=Array.from(new Set([...posts,...followingPosts].map(post=>post.id))).join(",");
 const feedPostIds=feedPostIdsKey?feedPostIdsKey.split(","):[];
 const [reportPost,setReportPost]=useState<string|null>(null),[reportReason,setReportReason]=useState("harassment"),[reportDetails,setReportDetails]=useState(""),[reportOffended,setReportOffended]=useState(false),[reportReply,setReportReply]=useState<string|null>(null);
 async function submitReport(postId:string){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="report:post:"+postId;if(!actions.begin(key,"Submitting your report for community review…"))return;
  try{
   const post=[...posts,...followingPosts].find(item=>item.id===postId);if(!post)throw new Error("Conversation not found.");
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {error}=await sb.rpc("submit_community_witness_report",{p_post_id:postId,p_target_user_id:post.author_id,p_reason:reportReason,p_details:reportDetails.trim()||null,p_offended:reportOffended});
   if(error)throw error;actions.succeed(key,"Your report has entered community witness review. Independent observers carry extra weight.");
   setReportDetails("");setReportOffended(false);
  }catch(error){actions.fail(key,error,"Could not submit this report. Check its status before trying again.");}
 }
 async function submitReplyReport(replyId:string){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="report:reply:"+replyId;if(!actions.begin(key,"Submitting your reply report for community review…"))return;
  try{
   const reply=Object.values(replies).flat().find(item=>item.id===replyId);if(!reply)throw new Error("Reply not found. Reopen the conversation and try again.");
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {error}=await sb.rpc("submit_community_witness_report",{p_post_id:reply.post_id,p_target_user_id:reply.author_id,p_reason:reportReason,p_details:reportDetails.trim()||null,p_offended:reportOffended});
   if(error)throw error;actions.succeed(key,"Your reply report has entered community witness review. Independent observers carry extra weight.");
   setReportDetails("");setReportOffended(false);
  }catch(error){actions.fail(key,error,"Could not submit this reply report. Check the case status before trying again.");}
 }
 async function publish(){
  setError("");setPollError("");const text=content.trim();if(!text||text.length>500)return;
  if(!signedIn){window.location.href="/login";return;}
  const options=pollOptions.map(v=>v.trim()).filter(Boolean);
  if(composeMode==="poll"&&(options.length<2||options.length>4||new Set(options.map(v=>v.toLowerCase())).size!==options.length)){setError("A poll needs 2–4 different options.");return;}
  const key="composer:publish";if(!actions.begin(key,composeMode==="poll"?"Publishing your poll…":"Publishing your post…"))return;
  try{
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   let createdPost:Post;
   if(composeMode==="poll"){
    const endsAt=pollDuration==="0"?null:new Date(Date.now()+Number(pollDuration)*86400000).toISOString();
    const {data:postId,error:publishError}=await sb.rpc("publish_area_poll",{p_content:text,p_options:options,p_ends_at:endsAt,p_community_id:communityId});
    if(publishError)throw publishError;if(!postId)throw new Error("The poll was not created. Please try again.");
    const {data:row,error:readError}=await sb.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").eq("id",postId).single();
    if(readError||!row?.id){actions.succeed(key,"Your poll was created. Refresh your feed to see it.");router.refresh();return;}
    createdPost=row as unknown as Post;
   }else{
    const payload:{author_id:string;content:string;quoted_post_id?:string;community_id?:string|null}={author_id:user.id,content:text};
    if(communityId)payload.community_id=communityId;if(quoteTarget)payload.quoted_post_id=quoteTarget.id;
    const {data:row,error}=await sb.from("posts").insert(payload).select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").single();
    if(error)throw error;if(!row?.id)throw new Error("The post was not confirmed. Refresh your feed before trying again.");
    createdPost=row as unknown as Post;
   }
   const post={...createdPost,quoted_post:quoteTarget??null};setPosts(p=>[post,...p]);setFollowingPosts(p=>[post,...p.filter(item=>item.id!==post.id)]);
   setContent("");setQuoteTarget(null);setComposeMode("post");setPollOptions(["",""]);setPollDuration("3");
   actions.succeed(key,composeMode==="poll"?"Your poll is live on AREA.":"Your post is live on AREA.");
  }catch(error){actions.fail(key,error,composeMode==="poll"?"Could not publish your poll. Check your feed before trying again.":"Could not publish your post. Check your feed before trying again.");}
 }
 async function loadChallenges(postId:string){const sb=createClient();const {data,error}=await sb.from("argument_challenges").select("id,post_id,challenger_id,challenged_id,winner_id,resolution,intensity,status,created_at,expires_at,challenger:profiles!argument_challenges_challenger_id_fkey(username,display_name),challenged:profiles!argument_challenges_challenged_id_fkey(username,display_name)").eq("post_id",postId).order("created_at",{ascending:false}).limit(12);if(error)throw error;setChallenges(v=>({...v,[postId]:(data??[]) as Challenge[]}));setLoaded(v=>({...v,[postId]:true}));}
 async function toggleThread(postId:string){if(openPostId===postId){setOpenPostId(null);setTarget(null);return;}setOpenPostId(postId);setLoading(postId);setErrors(v=>({...v,[postId]:""}));
  try{const sb=createClient();const [rr]=await Promise.all([sb.from("replies").select("id,post_id,content,created_at,author_id,profiles!replies_author_id_fkey(username,display_name,area_class)").eq("post_id",postId).order("created_at",{ascending:true}),loadChallenges(postId)]);if(rr.error)throw rr.error;setReplies(v=>({...v,[postId]:((rr.data??[]) as Reply[]).filter(reply=>!blockedSet.has(reply.author_id))}));}
  catch(e){setErrors(v=>({...v,[postId]:"Could not load this conversation. Refresh and try again."}));}finally{setLoading(null);}}
 async function submitReply(postId:string){
  const text=(drafts[postId]??"").trim();if(!text||text.length>300)return;
  if(!signedIn){window.location.href="/login";return;}
  const key="reply:"+postId;if(!actions.begin(key,"Sending your reply…"))return;
  try{
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   let request=replyRequestIdsRef.current[postId];
   if(!request||request.content!==text){request={content:text,requestId:globalThis.crypto.randomUUID()};replyRequestIdsRef.current[postId]=request;}
   const {data:replyId,error:insertError}=await sb.rpc("create_area_reply",{p_post_id:postId,p_content:text,p_request_id:request.requestId});
   if(insertError)throw insertError;if(!replyId)throw new Error("The reply could not be confirmed. Retry safely.");
   delete replyRequestIdsRef.current[postId];
   setDrafts(v=>v[postId]?.trim()===text?({...v,[postId]:""}):v);
   const {data:freshReplies,error:refreshError}=await sb.from("replies").select("id,post_id,content,created_at,author_id,profiles!replies_author_id_fkey(username,display_name,area_class)").eq("post_id",postId).order("created_at",{ascending:true});
   if(refreshError){router.refresh();actions.succeed(key,"Your reply was sent. Reopen the conversation to see it.");return;}
   setReplies(v=>({...v,[postId]:((freshReplies??[]) as Reply[]).filter(reply=>!blockedSet.has(reply.author_id))}));
   actions.succeed(key,"Your reply is in the conversation.");
  }catch(error){actions.fail(key,error,"Could not confirm your reply. Your draft is preserved; reopen the conversation before trying again.");}
 }
 function callOut(postId:string,userId:string,name:string){if(!signedIn){window.location.href="/login";return;}actions.reset("callout:"+postId);setTarget({postId,userId,name});if(openPostId!==postId)void toggleThread(postId);}
 async function sendChallenge(){
  if(!target||!currentUserId)return;
  const calloutTarget=target,key="callout:"+target.postId,sb=createClient();
  if(!actions.begin(key,"Publishing your public callout…"))return;
  try{
   const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {data,error}=await sb.rpc("create_argument_challenge",{p_post_id:calloutTarget.postId,p_opponent_id:calloutTarget.userId,p_intensity:1});
   if(error)throw error;if(!data)throw new Error("The callout was not confirmed.");
   const created={...(data as Challenge),challenger:null,challenged:{username:"",display_name:calloutTarget.name}} as Challenge;
   setChallenges(v=>({...v,[calloutTarget.postId]:[created,...(v[calloutTarget.postId]??[]).filter(item=>item.id!==created.id)]}));
   setLoaded(v=>({...v,[calloutTarget.postId]:true}));setTarget(null);
   actions.succeed(key,"Your public callout is live in the conversation.");
   void loadChallenges(calloutTarget.postId).catch(()=>{});router.refresh();
  }catch(error){
   const {data:existing,error:readError}=await sb.from("argument_challenges").select("id,status,post_id,challenger_id,challenged_id,intensity,expires_at,created_at").eq("post_id",calloutTarget.postId).eq("challenger_id",currentUserId).eq("challenged_id",calloutTarget.userId).in("status",["pending","active"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(!readError&&existing?.id){
    const confirmed={...(existing as Challenge),challenger:null,challenged:{username:"",display_name:calloutTarget.name}} as Challenge;
    setChallenges(v=>({...v,[calloutTarget.postId]:[confirmed,...(v[calloutTarget.postId]??[]).filter(item=>item.id!==confirmed.id)]}));
    setLoaded(v=>({...v,[calloutTarget.postId]:true}));setTarget(null);
    actions.succeed(key,"Your callout is already live. The conversation has been refreshed.");
    void loadChallenges(calloutTarget.postId).catch(()=>{});router.refresh();return;
   }
   actions.fail(key,error,"Could not confirm this callout. Refresh the conversation before trying again.");
  }
 }
 async function respond(challenge:Challenge,accept:boolean){
  const key="challenge:"+challenge.id,sb=createClient();if(!actions.begin(key,"Updating the challenge invitation…"))return;
  try{
   if(challenge.status==="pending"&&Date.now()>=new Date(challenge.expires_at).getTime()){
    actions.fail(key,new Error("Invitation expired"),"This invitation has expired. It can no longer be accepted or declined.");
    setClientNow(Date.now());void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();return;
   }
   const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {error}=await sb.rpc("respond_argument_challenge",{p_challenge_id:challenge.id,p_accept:accept});
   if(error)throw error;
   actions.succeed(key,accept?"Invitation accepted. The exchange is now open.":"Invitation declined. The invitation is closed.");
   void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();
  }catch(error){
   const {data:current,error:readError}=await sb.from("argument_challenges").select("status").eq("id",challenge.id).maybeSingle();
   const expected=accept?"active":"declined";
   if(!readError&&current?.status===expected){
    actions.succeed(key,accept?"Invitation accepted. The exchange is now open.":"Invitation declined. The invitation is closed.");
    void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();return;
   }
   actions.fail(key,error,"Could not update this invitation. Refresh the conversation before trying again.");
  }
 }
 async function resolveChallenge(challenge:Challenge,resolution:"conceded"|"walked_away"){
  const key="challenge:"+challenge.id,sb=createClient();if(!actions.begin(key,"Closing this exchange…"))return;
  const successMessage=resolution==="conceded"?"Concession recorded. The point and outcome are now in the Chronicle.":"The exchange is closed. No winner was declared; the outcome is in the Chronicle.";
  try{
   const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {error}=await sb.rpc("resolve_argument_challenge",{p_challenge_id:challenge.id,p_resolution:resolution});
   if(error)throw error;
   setPendingResolution(null);actions.succeed(key,successMessage);
   void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();
  }catch(error){
   const {data:current,error:readError}=await sb.from("argument_challenges").select("status,resolution").eq("id",challenge.id).maybeSingle();
   if(!readError&&current?.status==="ended"&&current?.resolution===resolution){
    setPendingResolution(null);actions.succeed(key,successMessage);
    void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();return;
   }
   actions.fail(key,error,"Could not close this exchange. Refresh the conversation before trying again.");
  }
 }
 async function escalate(challenge:Challenge,nextIntensity:2|3){
  const key="challenge:"+challenge.id,sb=createClient();if(!actions.begin(key,"Confirming the paid escalation…"))return;
  const successMessage=nextIntensity===2?"Escalation confirmed. The exchange is now Heated.":"Escalation confirmed. The exchange is now Full Wahala.";
  try{
   const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Please sign in again.");
   const {error}=await sb.rpc("request_argument_escalation",{p_challenge_id:challenge.id,p_requested_intensity:nextIntensity});
   if(error)throw error;
   setPendingEscalation(null);
   setChallenges(v=>({...v,[challenge.post_id]:(v[challenge.post_id]??[]).map(item=>item.id===challenge.id?{...item,intensity:nextIntensity}:item)}));
   actions.succeed(key,successMessage);void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();
  }catch(error){
   // The RPC locks the challenge, charges the wallet and advances intensity in one transaction.
   // Reading the authoritative intensity lets us distinguish a committed timeout from a failed charge.
   const {data:request,error:readError}=await sb.from("argument_escalation_requests").select("id,status,requested_intensity,requester_id").eq("challenge_id",challenge.id).eq("requester_id",currentUserId).eq("requested_intensity",nextIntensity).eq("status","accepted").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(!readError&&request?.id){
    const {data:current}=await sb.from("argument_challenges").select("intensity").eq("id",challenge.id).maybeSingle();
    setPendingEscalation(null);
    const confirmedIntensity=Math.max(nextIntensity,Number(current?.intensity??nextIntensity)) as Challenge["intensity"];
    setChallenges(v=>({...v,[challenge.post_id]:(v[challenge.post_id]??[]).map(item=>item.id===challenge.id?{...item,intensity:confirmedIntensity}:item)}));
    actions.succeed(key,successMessage);void loadChallenges(challenge.post_id).catch(()=>{});router.refresh();return;
   }
   actions.fail(key,error,"Could not confirm this escalation. Refresh the conversation and wallet before trying again.");
  }
 }
 useEffect(()=>{if(!signedIn||!currentUserId){setBookmarkData({});return;}let cancelled=false;const ids=feedPostIds;if(!ids.length){setBookmarkData({});return;}const sb=createClient();void sb.from("post_bookmarks").select("post_id").eq("user_id",currentUserId).in("post_id",ids).then(({data,error})=>{if(cancelled)return;if(error){setBookmarkError("Saved posts are temporarily unavailable.");return;}const next:Record<string,boolean>={};for(const row of data??[])next[row.post_id]=true;setBookmarkData(next);});return()=>{cancelled=true;};},[feedPostIdsKey,signedIn,currentUserId]);
 async function toggleBookmark(postId:string){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="bookmark:"+postId;if(!actions.begin(key,"Updating your saved posts…"))return;
  const sb=createClient(),saved=!!bookmarkData[postId],desired=!saved;
  const apply=(isSaved:boolean)=>{setBookmarkData(v=>({...v,[postId]:isSaved}));if(!isSaved&&!loadFallback)setPosts(v=>v.filter(post=>post.id!==postId));};
  try{
   const result=saved?await sb.from("post_bookmarks").delete().eq("post_id",postId).eq("user_id",currentUserId):await sb.from("post_bookmarks").upsert({post_id:postId,user_id:currentUserId},{onConflict:"post_id,user_id",ignoreDuplicates:true});
   if(result.error)throw result.error;
   const {data,error}=await sb.from("post_bookmarks").select("post_id").eq("post_id",postId).eq("user_id",currentUserId).maybeSingle();
   if(error)throw error;const confirmed=!!data;apply(confirmed);
   if(confirmed!==desired)throw new Error("The saved state did not match the requested change.");
   actions.succeed(key,desired?"Saved to your bookmarks.":"Removed from your saved posts.");
  }catch(error){
   const {data,error:readError}=await sb.from("post_bookmarks").select("post_id").eq("post_id",postId).eq("user_id",currentUserId).maybeSingle();
   if(readError){actions.fail(key,error,"Could not confirm this saved-post change. Refresh your bookmarks before trying again.");return;}
   const confirmed=!!data;apply(confirmed);
   if(confirmed===desired)actions.succeed(key,"Your saved-post state has been refreshed.");
   else actions.fail(key,error,"Could not update your saved posts. Refresh before trying again.");
  }
 }
 useEffect(()=>{let cancelled=false;const ids=feedPostIds;if(!ids.length){setRepostData({});return;}const sb=createClient();void sb.from("post_reposts").select("post_id,user_id").in("post_id",ids).then(({data,error})=>{if(cancelled)return;if(error){setRepostError("Reposts are temporarily unavailable.");return;}const next:Record<string,{count:number;mine:boolean}>={};for(const row of (data??[]) as RepostRow[]){const item=next[row.post_id]??{count:0,mine:false};item.count+=1;if(row.user_id===currentUserId)item.mine=true;next[row.post_id]=item;}setRepostData(next);});return()=>{cancelled=true;};},[feedPostIdsKey,currentUserId]);
 async function toggleRepost(postId:string){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="repost:"+postId;if(!actions.begin(key,"Updating your repost…"))return;
  const sb=createClient(),mine=repostData[postId]?.mine??false,desired=!mine;
  const reconcile=async()=>{
   const [{data:own,error:ownError},{count,error:countError}]=await Promise.all([
    sb.from("post_reposts").select("post_id").eq("post_id",postId).eq("user_id",currentUserId).maybeSingle(),
    sb.from("post_reposts").select("post_id",{count:"exact",head:true}).eq("post_id",postId)
   ]);
   if(ownError||countError)return null;return {mine:!!own,count:count??0};
  };
  try{
   const result=mine?await sb.from("post_reposts").delete().eq("post_id",postId).eq("user_id",currentUserId):await sb.from("post_reposts").upsert({post_id:postId,user_id:currentUserId},{onConflict:"post_id,user_id",ignoreDuplicates:true});
   if(result.error)throw result.error;const confirmed=await reconcile();if(!confirmed)throw new Error("Could not refresh repost state.");
   setRepostData(v=>({...v,[postId]:confirmed}));if(confirmed.mine!==desired)throw new Error("The repost state did not match the requested change.");
   actions.succeed(key,desired?"Reposted to the street.":"Your repost was removed.");
  }catch(error){
   const confirmed=await reconcile();if(!confirmed){actions.fail(key,error,"Could not confirm this repost. Refresh the conversation before trying again.");return;}
   setRepostData(v=>({...v,[postId]:confirmed}));
   if(confirmed.mine===desired)actions.succeed(key,"Your repost is saved and the count has been refreshed.");
   else actions.fail(key,error,"Could not update this repost. Refresh the conversation before trying again.");
  }
 }
 
 useEffect(()=>{let cancelled=false;const ids=feedPostIds;if(!ids.length){setPollData({});return;}const sb=createClient();void sb.from("post_polls").select("id,post_id,ends_at,poll_options(id,option_text,position),poll_votes(option_id,user_id)").in("post_id",ids).then(({data,error})=>{if(cancelled)return;if(error){setPollError("Polls are temporarily unavailable.");return;}const next:Record<string,PollView>={};for(const raw of (data??[]) as unknown as PollRow[]){const counts:Record<string,number>={};for(const option of raw.poll_options??[])counts[option.id]=0;let mine:string|null=null;for(const vote of raw.poll_votes??[]){counts[vote.option_id]=(counts[vote.option_id]??0)+1;if(vote.user_id===currentUserId)mine=vote.option_id;}const total=Object.values(counts).reduce((a,b)=>a+b,0);next[raw.post_id]={id:raw.id,endsAt:raw.ends_at,options:[...(raw.poll_options??[])].sort((a,b)=>a.position-b.position),counts,mine,total};}setPollData(next);});return()=>{cancelled=true;};},[feedPostIdsKey,currentUserId]);
 async function votePoll(postId:string,optionId:string){
  const poll=pollData[postId];if(!poll)return;
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  if(poll.endsAt&&new Date(poll.endsAt).getTime()<=Date.now())return;
  const key="poll:"+postId;if(!actions.begin(key,"Recording your vote…"))return;
  const optimisticCounts={...poll.counts};
  if(poll.mine!==optionId){
   if(poll.mine)optimisticCounts[poll.mine]=Math.max(0,(optimisticCounts[poll.mine]??0)-1);
   optimisticCounts[optionId]=(optimisticCounts[optionId]??0)+1;
  }
  const optimistic:PollView={...poll,counts:optimisticCounts,mine:optionId,total:poll.total+(poll.mine?0:1)};
  setPollData(v=>({...v,[postId]:optimistic}));
  try{
   const sb=createClient();const {data,error}=await sb.rpc("cast_area_poll_vote",{p_poll_id:poll.id,p_option_id:optionId});
   if(error)throw error;
   const rows=(data??[]) as unknown as PollVoteResult[];
   if(!rows.length)throw new Error("Your vote could not be confirmed.");
   const counts:Record<string,number>={};for(const option of poll.options)counts[option.id]=0;
   for(const row of rows)counts[row.option_id]=Number(row.vote_count);
   const first=rows[0];
   setPollData(v=>{const current=v[postId]??poll;return {...v,[postId]:{...current,counts,mine:first.mine??optionId,total:Number(first.total_votes)}};});
   actions.succeed(key,"Your vote has been recorded.");
  }catch(e){
   setPollData(v=>({...v,[postId]:poll}));
   actions.fail(key,e,"Your vote couldn't be confirmed. Your previous selection has been restored. Refresh the poll before trying again.");
  }
 }
 function addQuote(post:Post){if(!signedIn){window.location.href="/login";return;}setQuoteTarget(post);setComposeMode("post");setError("");document.querySelector(".compose")?.scrollIntoView({behavior:"smooth",block:"center"});}
 async function sharePost(postId:string){
  const key="share:"+postId;if(!actions.begin(key,"Preparing your conversation link…"))return;
  const url=window.location.origin+window.location.pathname+window.location.search+"#post-"+postId;
  try{
   if(navigator.share){await navigator.share({title:"AREA conversation",text:"Join this conversation on AREA.",url});actions.succeed(key,"Conversation shared.");}
   else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);actions.succeed(key,"Conversation link copied.");}
   else actions.fail(key,new Error("Share unavailable"),"Direct sharing is unavailable here. Copy the page address to share this post.");
  }catch(error){if(error instanceof Error&&error.name==="AbortError"){actions.cancel(key);return;}actions.fail(key,error,"Could not open sharing. You can copy the page address and share it.");}
 }
 async function sharePostToCommons(post:Post){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="commons:"+post.id;
  if(communityId||post.community_id){actions.fail(key,new Error("Private community post"),"Community-only conversations cannot be shared into the public Commons.");return;}
  if(!actions.begin(key,"Sharing this conversation to Commons…"))return;
  try{
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Your session changed. Sign in again.");
   const url=window.location.origin+"/p/"+post.id;const {error}=await sb.from("area_society_chat_messages").insert({sender_id:user.id,body:"Street conversation: "+url});
   if(error)throw error;actions.succeed(key,"Conversation shared to Commons.");router.push("/society/chat");
  }catch(error){actions.fail(key,error,"Could not confirm that the conversation reached Commons. Check the chat before trying again.");}
 }
 useEffect(()=>{if(initialPosts.length||!loadFallback){setFeedLoading(false);return;}let cancelled=false;const sb=createClient();let query=sb.from("posts").select("id,content,created_at,author_id,quoted_post_id,profiles!posts_author_id_fkey(username,display_name,area_class)").order("created_at",{ascending:false}).limit(40);query=communityId?query.eq("community_id",communityId):query.is("community_id",null);void query.then(async({data,error})=>{if(cancelled)return;if(error){setError("Could not load the street right now.");}else{const raw=(data??[]) as Post[];const quoteIds=Array.from(new Set(raw.flatMap(p=>p.quoted_post_id?[p.quoted_post_id]:[])));let quoteMap=new Map<string,QuotePost>();if(quoteIds.length){const {data:quotes,error:quoteError}=await sb.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(username,display_name,area_class)").in("id",quoteIds);if(quoteError){setError("Could not load quoted posts.");}else{quoteMap=new Map((quotes??[]).map(q=>[q.id,q as QuotePost]));}}setPosts(raw.map(p=>({...p,quoted_post:p.quoted_post_id?quoteMap.get(p.quoted_post_id)??null:null})));}setFeedLoading(false);});return()=>{cancelled=true;};},[initialPosts,loadFallback,communityId]);
 useEffect(()=>{let cancelled=false;const ids=feedPostIds;if(!ids.length)return;const sb=createClient();void sb.from("post_reactions").select("post_id,user_id,reaction_type").in("post_id",ids).then(({data,error})=>{if(cancelled)return;if(error){setReactionError("Reactions are temporarily unavailable.");return;}const next:Record<string,{counts:Record<ReactionType,number>;mine:ReactionType|null}>={};for(const row of (data??[]) as ReactionRow[]){const item=next[row.post_id]??{counts:{valid:0,cap:0,laugh:0,wahala:0,educated:0,na_lie:0},mine:null};item.counts[row.reaction_type]+=1;if(row.user_id===currentUserId)item.mine=row.reaction_type;next[row.post_id]=item;}setReactionData(next);});return()=>{cancelled=true;};},[feedPostIdsKey,currentUserId]);
 async function toggleReaction(postId:string,type:ReactionType){
  if(!signedIn||!currentUserId){window.location.href="/login";return;}
  const key="reaction:"+postId;if(!actions.begin(key,"Updating your reaction…"))return;
  const sb=createClient(),current=reactionData[postId]?.mine,desired=current===type?null:type;
  const applyRows=(rows:ReactionRow[])=>{
   const next={counts:{valid:0,cap:0,laugh:0,wahala:0,educated:0,na_lie:0},mine:null as ReactionType|null};
   for(const row of rows){next.counts[row.reaction_type]+=1;if(row.user_id===currentUserId)next.mine=row.reaction_type;}
   setReactionData(v=>({...v,[postId]:next}));return next;
  };
  try{
   const result=desired===null?await sb.from("post_reactions").delete().eq("post_id",postId).eq("user_id",currentUserId):await sb.from("post_reactions").upsert({post_id:postId,user_id:currentUserId,reaction_type:desired},{onConflict:"post_id,user_id"});
   if(result.error)throw result.error;
   const {data,error}=await sb.from("post_reactions").select("post_id,user_id,reaction_type").eq("post_id",postId);
   if(error)throw error;const actual=applyRows((data??[]) as ReactionRow[]);
   if(actual.mine!==desired)throw new Error("The reaction state did not match the requested change.");
   actions.succeed(key,desired===null?"Your reaction was removed.":"Your reaction was added.");
  }catch(error){
   const {data,error:readError}=await sb.from("post_reactions").select("post_id,user_id,reaction_type").eq("post_id",postId);
   if(readError){actions.fail(key,error,"Could not confirm your reaction. Refresh this conversation before trying again.");return;}
   const actual=applyRows((data??[]) as ReactionRow[]);
   if(actual.mine===desired)actions.succeed(key,"Your reaction is saved and the counts have been refreshed.");
   else actions.fail(key,error,"Could not save your reaction. Refresh this conversation before trying again.");
  }
 }
 const blockedSet=new Set(blockedUserIds);const visiblePosts=(activeStream==="street"?posts:followingPosts).filter(post=>!blockedSet.has(post.author_id));
 return <>{initialLoadError&&<p className="error" role="alert">{initialLoadError} <button type="button" className="text-action" onClick={()=>router.refresh()}>Refresh</button></p>}{signedIn ? <div className="compose"><div className="compose-topline"><h2 className="heading">What's happening in your AREA?</h2><div className="compose-tabs"><button type="button" className={composeMode==="post"?"active":""} onClick={()=>setComposeMode("post")} disabled={feedUnavailable||actions.isBusy("composer:publish")}>Post</button><button type="button" className={composeMode==="poll"?"active":""} onClick={()=>{setComposeMode("poll");setQuoteTarget(null);}} disabled={feedUnavailable||actions.isBusy("composer:publish")}>Poll</button></div></div>
  {quoteTarget&&<div className="quote-compose-preview"><span>QUOTING @{profileOf(quoteTarget.profiles)?.username||"citizen"}</span><p>{quoteTarget.content}</p><button type="button" onClick={()=>setQuoteTarget(null)}>Remove quote ×</button></div>}
  <textarea maxLength={500} value={content} onChange={e=>{actions.reset("composer:publish");setContent(e.target.value);}} disabled={feedUnavailable||actions.isBusy("composer:publish")} placeholder={composeMode==="poll"?"Ask the street a question…":signedIn?"Drop the gist. Keep it real…":"Sign in to join the conversation."}/><div className="composer-hints"><span>@mention a citizen</span><span>#start a topic</span></div>
  {composeMode==="poll"&&<div className="poll-builder"><div className="poll-builder-heading"><strong>Put it to the street</strong><span>2–4 options</span></div>{pollOptions.map((option,index)=><div className="poll-option-input" key={index}><span>{index+1}</span><input maxLength={80} value={option} placeholder={"Option "+(index+1)} onChange={e=>{actions.reset("composer:publish");setPollOptions(v=>v.map((x,i)=>i===index?e.target.value:x));}}/>{pollOptions.length>2&&<button type="button" aria-label="Remove option" disabled={actions.isBusy("composer:publish")} onClick={()=>{actions.reset("composer:publish");setPollOptions(v=>v.filter((_,i)=>i!==index));}}>×</button>}</div>)}{pollOptions.length<4&&<button className="text-action" type="button" disabled={actions.isBusy("composer:publish")} onClick={()=>{actions.reset("composer:publish");setPollOptions(v=>[...v,""]);}}>+ Add another option</button>}<label className="poll-duration">Poll closes<select value={pollDuration} disabled={actions.isBusy("composer:publish")} onChange={e=>{actions.reset("composer:publish");setPollDuration(e.target.value);}}><option value="1">In 24 hours</option><option value="3">In 3 days</option><option value="7">In 7 days</option><option value="0">Never</option></select></label></div>}
  <div className="composefoot"><span>{content.length}/500 characters</span><button className="btn primary" onClick={publish} disabled={feedUnavailable||actions.isBusy("composer:publish")||!content.trim()}>{actions.isBusy("composer:publish")?"Publishing…":composeMode==="poll"?"Publish poll":quoteTarget?"Quote post":"Post to AREA"}</button></div>{actions.states["composer:publish"]&&<AreaActionFeedback state={actions.states["composer:publish"]} />}{actionNotice&&<p className="notice" role="status" aria-live="polite">{actionNotice}</p>}{error&&<p className="error" role="alert">{error}</p>}{reactionError&&<p className="error" role="alert">{reactionError}</p>}{pollError&&<p className="error">{pollError}</p>}{bookmarkError&&<p className="error">{bookmarkError}</p>}{repostError&&<p className="error">{repostError}</p>}</div> : <section className="compose guest-compose">
  <span className="mini-label">THE STREET IS OPEN</span>
  <h2 className="heading">Your voice belongs in the conversation.</h2>
  <p className="notice">Read the street first. When you have something to add, join AREA to post, reply, react and build your own circle. You do not need to learn every feature before you start.</p>
  <div className="composefoot"><Link className="btn primary" href="/signup">Join the conversation</Link><Link className="text-action" href="/login">Already a citizen? Sign in</Link></div>
 </section>}
 {newStreetPosts>0&&<div className="area-new-posts-notice"><span>{newStreetPosts} new post{newStreetPosts===1?"":"s"} from the street</span><button type="button" onClick={()=>{setNewStreetPosts(0);router.refresh();}}>Bring me up to date ↗</button></div>}
 <div className="feed-divider"><div className="stream-heading"><div><span className="mini-label">THE CONVERSATION</span><h2 className="heading">{activeStream==="street"?(streamTitle||"Fresh from the street"):"Your people, your gist"}</h2></div><div className="stream-switch" role="tablist" aria-label="Choose your feed"><button type="button" role="tab" aria-selected={activeStream==="street"} aria-pressed={activeStream==="street"} onClick={()=>setActiveStream("street")}>The street</button><button type="button" role="tab" aria-selected={activeStream==="following"} aria-pressed={activeStream==="following"} onClick={()=>setActiveStream("following")}>Following</button></div></div>{feedLoading&&activeStream==="street"?<div className="empty">Getting the street ready…</div>:!visiblePosts.length?<div className="empty">{feedUnavailable?"The Street is paused until we can verify your block list. Refresh to try again.":activeStream==="following"?(signedIn?"Your circle is quiet for now. Follow citizens whose gist you rate; their posts will show up here.":"Sign in to build your own corner of the street."):(emptyMessage||"The street is quiet. Be the first to start the gist.")}</div>:visiblePosts.map(post=>{const p=profileOf(post.profiles),thread=replies[post.id]??[],cs=challenges[post.id]??[],opened=openPostId===post.id,poll=pollData[post.id];
  const quoted=quoteOf(post.quoted_post);const repost=repostData[post.id];return <article className="post" id={"post-"+post.id} key={post.id}>{post.reposted_by&&<div className="repost-banner">↻ {profileOf(post.reposted_by??null)?.display_name||"A citizen"} reposted · {post.reposted_at?when(post.reposted_at):"shared again"}</div>}<div className="posthead"><div className="avatar">{(p?.display_name||"A").slice(0,1).toUpperCase()}</div><div><div className="postname">{p?.username?<Link className="profile-name-link" href={"/u/"+encodeURIComponent(p.username)}>{p.display_name||"AREA Citizen"}</Link>:(p?.display_name||"AREA Citizen")} {p?.area_class&&<span className="tag">{p.area_class.toUpperCase()}</span>}</div><div className="meta">@{p?.username||"citizen"} · {when(post.created_at)}</div></div></div><p className="content">{renderStreetText(post.content)}</p>{quoted&&<div className="quoted-post"><div className="quoted-post-meta">↗ @{profileOf(quoted.profiles)?.username||"citizen"} · ORIGINAL POST</div><p>{renderStreetText(quoted.content)}</p></div>}{poll&&<section className="poll-card" aria-label="Poll"><div className="poll-card-top"><span>THE STREET VOTES</span><span>{poll.endsAt?(new Date(poll.endsAt).getTime()>Date.now()?"CLOSES "+new Date(poll.endsAt).toLocaleDateString():"CLOSED"):"NO CLOSING DATE"}</span></div>{poll.options.map(option=>{const count=poll.counts[option.id]??0,percent=poll.total?Math.round(count/poll.total*100):0,closed=!!poll.endsAt&&new Date(poll.endsAt).getTime()<=Date.now();return <button type="button" key={option.id} className={poll.mine===option.id?"poll-choice selected":"poll-choice"} aria-pressed={poll.mine===option.id} onClick={()=>void votePoll(post.id,option.id)} disabled={closed||!signedIn||actions.isBusy("poll:"+post.id)}><span className="poll-choice-line"><b>{option.option_text}</b><small>{count} · {percent}%</small></span><span className="poll-track"><span style={{width:percent+"%"}}/></span></button>;})}<div className="poll-card-foot"><span>{poll.total} {poll.total===1?"vote":"votes"}</span><span>{actions.isBusy("poll:"+post.id)?"Recording vote…":poll.mine?"Your vote is in":signedIn?"Choose an option":"Sign in to vote"}</span></div>{actions.states["poll:"+post.id]&&<AreaActionFeedback state={actions.states["poll:"+post.id]} />}{pollError&&<p className="error" role="alert">{pollError}</p>}</section>}<div className="post-reactions" aria-label="React to this post">{reactionOptions.map(option=>{const data=reactionData[post.id];const count=data?.counts[option.type]??0;const selected=data?.mine===option.type;return <button type="button" key={option.type} className={selected?"post-reaction selected":"post-reaction"} aria-pressed={selected} disabled={actions.isBusy("reaction:"+post.id)} onClick={()=>void toggleReaction(post.id,option.type)}><span>{option.symbol}</span><b>{option.label}</b><small>{count}</small></button>;})}</div>
   <div className="actions"><button className="text-action" onClick={()=>void toggleThread(post.id)}>{opened?"Close conversation":"Reply / view conversation"}{thread.length>0?" · "+thread.length:""}</button><button className="text-action" onClick={()=>addQuote(post)}>Quote</button><button className="text-action" aria-pressed={!!repost?.mine} disabled={actions.isBusy("repost:"+post.id)} onClick={()=>void toggleRepost(post.id)}>{repost?.mine?"Reposted ✓":"Repost"}{(repost?.count??0)>0?" · "+repost!.count:""}</button><button className="text-action" aria-pressed={!!bookmarkData[post.id]} disabled={actions.isBusy("bookmark:"+post.id)} onClick={()=>void toggleBookmark(post.id)}>{bookmarkData[post.id]?"Saved ✓":"Save"}</button>{currentUserId!==post.author_id&&<button className="text-action" onClick={()=>callOut(post.id,post.author_id,p?.display_name||"this citizen")}>Call out</button>}{currentUserId!==post.author_id&&<BlockCitizen profileId={post.author_id} currentUserId={currentUserId}/>}<button className="text-action" type="button" disabled={actions.isBusy("share:"+post.id)} onClick={()=>void sharePost(post.id)}>↗ Share</button>{signedIn&&!communityId&&!post.community_id&&<button className="text-action" type="button" disabled={actions.isBusy("commons:"+post.id)} onClick={()=>void sharePostToCommons(post)}>{actions.isBusy("commons:"+post.id)?"Sharing…":"Share to Commons"}</button>}{signedIn&&currentUserId!==post.author_id&&<button className="text-action" onClick={()=>{if(actions.isBusy("report:post:"+post.id))return;setReportPost(reportPost===post.id?null:post.id);actions.reset("report:post:"+post.id);setReportOffended(false);}}>Report</button>}</div>
   {actions.states["reaction:"+post.id]&&<AreaActionFeedback state={actions.states["reaction:"+post.id]} />}{actions.states["repost:"+post.id]&&<AreaActionFeedback state={actions.states["repost:"+post.id]} />}{actions.states["bookmark:"+post.id]&&<AreaActionFeedback state={actions.states["bookmark:"+post.id]} />}{actions.states["share:"+post.id]&&<AreaActionFeedback state={actions.states["share:"+post.id]} />}{actions.states["commons:"+post.id]&&<AreaActionFeedback state={actions.states["commons:"+post.id]} />}
   {reportPost===post.id&&<form className="post-report-form" onSubmit={e=>{e.preventDefault();void submitReport(post.id);}}><strong>Refer this conversation to the community</strong><select value={reportReason} onChange={e=>setReportReason(e.target.value)}><option value="threats">Threats</option><option value="harassment">Targeted harassment</option><option value="bullying">Bullying</option><option value="doxxing">Doxxing / private information</option><option value="other">Other</option></select><textarea value={reportDetails} maxLength={1000} onChange={e=>setReportDetails(e.target.value)} placeholder="Add context (optional)…" rows={2}/><label className="report-offended-choice"><input type="checkbox" checked={reportOffended} onChange={e=>setReportOffended(e.target.checked)}/> I am directly affected by this conduct</label><div><button type="button" className="text-action" disabled={actions.isBusy("report:post:"+post.id)} onClick={()=>setReportPost(null)}>Cancel</button><button className="btn primary" disabled={actions.isBusy("report:post:"+post.id)||actions.states["report:post:"+post.id]?.status==="success"}>{actions.isBusy("report:post:"+post.id)?"Sending…":actions.states["report:post:"+post.id]?.status==="success"?"Submitted":"Submit report"}</button></div>{actions.states["report:post:"+post.id]&&<AreaActionFeedback state={actions.states["report:post:"+post.id]} />}</form>}
   {opened&&<section className="reply-panel" aria-label="Post conversation"><h3 className="reply-heading">The conversation</h3>
    {target?.postId===post.id&&<div className="challenge-compose"><strong>Call out {target.name}</strong><p>No invitation needed. Your callout goes public on the yard. Pick the temperature.</p><div className="intensity-options"><div className="intensity-option selected"><b>Banter · Level 1</b><span>Every public callout starts here. Each increase is a separate AC-paid step.</span></div></div><p className="challenge-boundary">They can answer, ignore you, block you or walk away. Threats, doxxing, stalking and targeted harassment are still out of bounds.</p><div className="challenge-compose-actions"><button className="btn" onClick={()=>setTarget(null)} disabled={actions.isBusy("callout:"+post.id)}>Cancel</button><button className="btn primary" onClick={()=>void sendChallenge()} disabled={actions.isBusy("callout:"+post.id)}>{actions.isBusy("callout:"+post.id)?"Publishing…":"Make callout public"}</button></div></div>}{actions.states["callout:"+post.id]&&<AreaActionFeedback state={actions.states["callout:"+post.id]} />}
    {loading===post.id?<p className="notice">Loading replies…</p>:!thread.length?<p className="notice">No replies yet. You can start the conversation.</p>:<div className="reply-list">{thread.map(r=>{const rp=profileOf(r.profiles);return <div className="reply-item" key={r.id}><div className="reply-meta"><strong>{rp?.username?<Link className="profile-name-link" href={"/u/"+encodeURIComponent(rp.username)}>{rp.display_name||"AREA Citizen"}</Link>:(rp?.display_name||"AREA Citizen")}</strong><span>@{rp?.username||"citizen"}</span><span>· {when(r.created_at)}</span></div><p>{renderStreetText(r.content)}</p><div className="reply-actions">{currentUserId!==r.author_id&&<button className="text-action reply-challenge" onClick={()=>callOut(post.id,r.author_id,rp?.display_name||"this citizen")}>Call out</button>}{signedIn&&currentUserId!==r.author_id&&<button className="text-action" onClick={()=>{if(actions.isBusy("report:reply:"+r.id))return;setReportReply(reportReply===r.id?null:r.id);actions.reset("report:reply:"+r.id);setReportDetails("");setReportOffended(false);}}>Report reply</button>}{currentUserId!==r.author_id&&<BlockCitizen profileId={r.author_id} currentUserId={currentUserId}/>}</div>{reportReply===r.id&&<form className="post-report-form" onSubmit={e=>{e.preventDefault();void submitReplyReport(r.id);}}><strong>Refer this conversation to the community</strong><select value={reportReason} onChange={e=>setReportReason(e.target.value)}><option value="threats">Threats</option><option value="harassment">Targeted harassment</option><option value="bullying">Bullying</option><option value="doxxing">Doxxing / private information</option><option value="other">Other</option></select><textarea value={reportDetails} maxLength={1000} onChange={e=>setReportDetails(e.target.value)} placeholder="Add context (optional)…" rows={2}/><label className="report-offended-choice"><input type="checkbox" checked={reportOffended} onChange={e=>setReportOffended(e.target.checked)}/> I am directly affected by this conduct</label><div><button type="button" className="text-action" disabled={actions.isBusy("report:reply:"+r.id)} onClick={()=>setReportReply(null)}>Cancel</button><button className="btn primary" disabled={actions.isBusy("report:reply:"+r.id)||actions.states["report:reply:"+r.id]?.status==="success"}>{actions.isBusy("report:reply:"+r.id)?"Sending…":actions.states["report:reply:"+r.id]?.status==="success"?"Submitted":"Submit report"}</button></div>{actions.states["report:reply:"+r.id]&&<AreaActionFeedback state={actions.states["report:reply:"+r.id]} />}</form>}</div>;})}</div>}
    {errors[post.id]&&<p className="error">{errors[post.id]}</p>}{actions.states["reply:"+post.id]&&<AreaActionFeedback state={actions.states["reply:"+post.id]} />}
    {!!cs.length&&<div className="challenge-list"><h4>Public callouts</h4>{cs.map(c=>{const a=personOf(c.challenger),b=personOf(c.challenged),recipient=c.challenged_id===currentUserId,participant=c.challenger_id===currentUserId||recipient,invitationExpired=c.status==="pending"&&clientNow!==null&&new Date(c.expires_at).getTime()<=clientNow,invitationExpiry=c.status==="pending"&&!invitationExpired?new Intl.DateTimeFormat("en-NG",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}).format(new Date(c.expires_at)):null,actionState=actions.states["challenge:"+c.id];return <div className="challenge-card" key={c.id}><div className="challenge-card-main"><strong>{a?.display_name||"Citizen"} ↔ {b?.display_name||"Citizen"}</strong><span>{levels[c.intensity]} · {c.status==="active"?"Live exchange":c.status==="pending"?(invitationExpired?"Invitation expired":"Awaiting response"):c.status}</span>{c.status==="pending"&&<small>{invitationExpired?"This invitation has expired.": "Invitation expires "+invitationExpiry}</small>}{c.status==="active"&&<small>Open until resolved</small>}{c.status==="ended"&&c.resolution&&<small className="challenge-outcome">{c.resolution==="conceded"?(c.winner_id===c.challenger_id?(a?.display_name||"Challenger"):(b?.display_name||"Challenged"))+" takes the point":"Both walked away · no winner"}</small>}</div>{actionState&&<AreaActionFeedback state={actionState} />}{c.status==="pending"&&!invitationExpired&&recipient&&<div className="challenge-card-actions"><button className="btn primary" onClick={()=>void respond(c,true)} disabled={actions.isBusy("challenge:"+c.id)}>Accept invitation</button><button className="btn" onClick={()=>void respond(c,false)} disabled={actions.isBusy("challenge:"+c.id)}>Decline</button></div>}{c.status==="pending"&&!invitationExpired&&c.challenger_id===currentUserId&&<span className="challenge-note">Invitation awaiting a response.</span>}{c.status==="active"&&participant&&<div className="challenge-escalation"><span>Raise the heat. No permission needed.</span>{c.intensity===1&&<button className="btn" onClick={()=>{setPendingResolution(null);setPendingEscalation({challengeId:c.id,postId:c.post_id,level:2});}} disabled={actions.isBusy("challenge:"+c.id)}>Review Heated{escalationCostLabel("gbas_gbos_level_2_cost_ac")} ↗</button>}{c.intensity===2&&<button className="btn escalation-hot" onClick={()=>{setPendingResolution(null);setPendingEscalation({challengeId:c.id,postId:c.post_id,level:3});}} disabled={actions.isBusy("challenge:"+c.id)}>Review Full Wahala{escalationCostLabel("gbas_gbos_level_3_cost_ac")} ↗</button>}<button className="btn" onClick={()=>{setPendingEscalation(null);setPendingResolution({challengeId:c.id,postId:c.post_id,resolution:"conceded"});}} disabled={actions.isBusy("challenge:"+c.id)}>Concede</button><button className="btn" onClick={()=>{setPendingEscalation(null);setPendingResolution({challengeId:c.id,postId:c.post_id,resolution:"walked_away"});}} disabled={actions.isBusy("challenge:"+c.id)}>Walk away</button></div>}{pendingResolution?.challengeId===c.id&&<div className="inline-confirmation"><strong>{pendingResolution.resolution==="conceded"?"Concede this exchange?":"Walk away from this exchange?"}</strong><p>{pendingResolution.resolution==="conceded"?"The other citizen will be recorded as taking the point. This cannot be reversed.":"The exchange will close with no winner. Both sides can move on."} The outcome will be recorded in the public Chronicle.</p><div className="inline-confirmation-actions"><button className="btn" type="button" onClick={()=>setPendingResolution(null)} disabled={actions.isBusy("challenge:"+c.id)}>Cancel</button><button className="btn primary" type="button" onClick={()=>void resolveChallenge(c,pendingResolution.resolution)} disabled={actions.isBusy("challenge:"+c.id)}>{actions.isBusy("challenge:"+c.id)?"Closing…":pendingResolution.resolution==="conceded"?"Confirm concession":"Confirm walk away"}</button></div></div>}{pendingEscalation?.challengeId===c.id&&<div className="inline-confirmation"><strong>Confirm {pendingEscalation.level===2?"Heated":"Full Wahala"}?</strong><p>This raises the public exchange from {levels[c.intensity]} to {levels[pendingEscalation.level]}. The charge is {escalationPrice(pendingEscalation.level)===null?"unavailable":new Intl.NumberFormat("en-NG").format(escalationPrice(pendingEscalation.level)!)+ " AC"}. Check the amount before continuing; this paid escalation cannot be undone from this screen.</p><div className="inline-confirmation-actions"><button className="btn" type="button" onClick={()=>setPendingEscalation(null)} disabled={actions.isBusy("challenge:"+c.id)}>Cancel</button><button className="btn primary" type="button" onClick={()=>{setPendingEscalation(null);void escalate(c,pendingEscalation.level);}} disabled={actions.isBusy("challenge:"+c.id)||escalationPrice(pendingEscalation.level)===null}>{actions.isBusy("challenge:"+c.id)?"Processing…":"Confirm escalation"}</button></div></div>}</div>;})}</div>}
    
    {signedIn ? <div className="reply-compose"><textarea maxLength={300} value={drafts[post.id]??""} onChange={e=>setDrafts(v=>({...v,[post.id]:e.target.value}))} placeholder={signedIn?"Add your reply…":"Sign in to reply…"} aria-label="Write a reply"/><div className="reply-compose-footer"><span>{(drafts[post.id]??"").length}/300</span><button className="btn primary" onClick={()=>void submitReply(post.id)} disabled={actions.isBusy("reply:"+post.id)||!(drafts[post.id]??"").trim()}>{actions.isBusy("reply:"+post.id)?"Sending…":"Reply"}</button></div></div> : <div className="reply-compose"><p className="notice">Want to add your voice? Join AREA or sign in to reply to this conversation.</p><div className="reply-compose-footer"><Link className="text-action" href="/signup">Create your account</Link><Link className="text-action" href="/login">Sign in</Link></div></div>}
   </section>}</article>;
 })}</div><p className="notice">No permission slip needed to argue. Nobody owes you a reply. Threats, doxxing, stalking and targeted harassment have no place here.</p>{!signedIn&&<p className="notice"><Link href="/signup" className="green">Create your citizen account</Link> to post and take part.</p>}</>;
}