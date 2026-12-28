import { createClient } from "@/lib/supabase/server";
import GbasGbosBoard from "@/components/gbas-gbos-board";
import { getAreaBlockedUserIds } from "@/lib/area-blocks";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
export default async function GbasGbosPage(){
 const supabase=await createClient();
 if(!supabase)throwAreaLoadError(new Error("Supabase client unavailable"),"Gbas Gbos");
 let signedIn=false;let currentUserId:string|null=null;let blockedUserIds:string[]=[];let blockReadFailed=false;let areaClass:string|null=null;let economySettings:Record<string,number>={};let initialPosts:Parameters<typeof GbasGbosBoard>[0]["initialPosts"]=[];let initialChallenges:Parameters<typeof GbasGbosBoard>[0]["initialChallenges"]=[];let recentOutcomes:Parameters<typeof GbasGbosBoard>[0]["recentOutcomes"]=[];
 if(supabase){
  const {data:{user},error:authError}=await supabase.auth.getUser();if(authError&&!isExpectedNoSessionError(authError))blockReadFailed=true;signedIn=!!user;currentUserId=user?.id??null;
  if(user){const [blockList,{data:profile,error:profileError}]=await Promise.all([getAreaBlockedUserIds(supabase,user.id),supabase.from("profiles").select("area_class").eq("id",user.id).maybeSingle()]);if(profileError)throwAreaLoadError(profileError,"your class");if(blockList.error)blockReadFailed=true;else blockedUserIds=blockList.blockedUserIds;areaClass=profile?.area_class??null;}
  if(!blockReadFailed){
  const {data:settings,error:settingsError}=await supabase.from("area_economy_settings").select("setting_key,setting_value").in("setting_key",["gbas_gbos_level_2_cost_ac","gbas_gbos_level_3_cost_ac"]);throwAreaLoadError(settingsError,"Gbas Gbos settings");for(const row of settings??[])economySettings[row.setting_key]=Number(row.setting_value);
  const blockedSet=new Set(blockedUserIds);
  const now=new Date().toISOString();
  const [{data:posts,error:postsError},{data:challenges,error:challengesError},{data:outcomes,error:outcomesError}]=await Promise.all([
   supabase.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(username,display_name,area_class)").is("community_id",null).is("community_hidden_at",null).order("created_at",{ascending:false}).limit(30),
   supabase.from("argument_challenges").select("id,post_id,challenger_id,challenged_id,intensity,status,created_at,expires_at,posts!inner(id,content,community_id,community_hidden_at),challenger:profiles!argument_challenges_challenger_id_fkey(username,display_name),challenged:profiles!argument_challenges_challenged_id_fkey(username,display_name)").is("posts.community_id",null).is("posts.community_hidden_at",null).in("status",["pending","active"]).or(`status.eq.active,and(status.eq.pending,expires_at.gt.${now})`).order("created_at",{ascending:false}).limit(30),
   supabase.from("area_chronicle_entries").select("id,title,body,published_at,challenge_id,challenge:argument_challenges!area_chronicle_entries_challenge_id_fkey(post_id,challenger_id,challenged_id)").eq("status","published").eq("entry_type","outcome").not("challenge_id","is",null).order("published_at",{ascending:false}).limit(6)
  ]);
  throwAreaLoadError(postsError,"public Gbas Gbos posts");
  throwAreaLoadError(challengesError,"Gbas Gbos challenges");
  throwAreaLoadError(outcomesError,"Gbas Gbos outcomes");
  const visiblePosts=(posts??[]).filter(p=>!blockedSet.has(p.author_id));
  const visibleChallenges=(challenges??[]).filter(c=>!blockedSet.has(c.challenger_id)&&!blockedSet.has(c.challenged_id));
  const ids=visiblePosts.map(p=>p.id);
  const {data:replies,error:repliesError}=ids.length?await supabase.from("replies").select("id,post_id").in("post_id",ids):{data:[],error:null};
  throwAreaLoadError(repliesError,"Gbas Gbos reply counts");
  const counts=new Map<string,number>();for(const r of replies??[])counts.set(r.post_id,(counts.get(r.post_id)??0)+1);
  initialPosts=visiblePosts.map(p=>({...p,replyCount:counts.get(p.id)??0})) as typeof initialPosts;
  initialChallenges=visibleChallenges as typeof initialChallenges;
  recentOutcomes=(outcomes??[]).filter(entry=>{const source=Array.isArray(entry.challenge)?entry.challenge[0]:entry.challenge;return !!source&&!blockedSet.has(source.challenger_id)&&!blockedSet.has(source.challenged_id);}) as typeof recentOutcomes;
  }
 }
 return <GbasGbosBoard initialPosts={initialPosts} initialChallenges={initialChallenges} recentOutcomes={recentOutcomes} signedIn={signedIn} currentUserId={currentUserId} areaClass={areaClass} economySettings={economySettings} initialLoadError={blockReadFailed?"We couldn't verify your session or block settings, so the argument yard is paused. Refresh to try again.":null}/>;
}
