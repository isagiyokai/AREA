import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import SocietyHub from "@/components/society-hub";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
type CommunityRow={id:string;name:string;slug:string;description:string;access_mode:"open"|"approval"|"invite_only";created_at:string;created_by:string;creator:{username:string;display_name:string}|{username:string;display_name:string}[]|null};
export default async function SocietyPage(){
 const supabase=await createClient();if(!supabase)throw new Error("We couldn't connect to Society. Refresh to try again.");let signedIn=false,currentUserId:string|null=null;
 const {data:{user},error:authError}=await supabase.auth.getUser();if(authError&&!isExpectedNoSessionError(authError))throwAreaLoadError(authError,"your account session");signedIn=!!user;currentUserId=user?.id??null;
 let rows:CommunityRow[]=[];let memberIds:string[]=[];
 const {data,error:communitiesError}=await supabase.from("area_communities").select("id,name,slug,description,access_mode,created_at,created_by,creator:profiles!area_communities_created_by_fkey(username,display_name)").order("created_at",{ascending:false}).limit(100);throwAreaLoadError(communitiesError,"the community directory");rows=(data??[]) as unknown as CommunityRow[];
 if(currentUserId){const {data:members,error:membersError}=await supabase.from("area_community_members").select("community_id").eq("user_id",currentUserId);throwAreaLoadError(membersError,"your community memberships");memberIds=(members??[]).map(m=>m.community_id);}
 const {data:counts,error:countsError}=await supabase.rpc("get_area_community_counts");throwAreaLoadError(countsError,"community member counts");type CommunityCountRow={community_id:string;member_count:number};const countRows=(counts??[]) as CommunityCountRow[];const countMap=new Map(countRows.map((row:CommunityCountRow)=>[row.community_id,Number(row.member_count)]));const communities=rows.map(c=>({id:c.id,name:c.name,slug:c.slug,description:c.description,access_mode:c.access_mode||"open",created_at:c.created_at,created_by:c.created_by,member_count:countMap.get(c.id)??0,creator:Array.isArray(c.creator)?c.creator[0]??null:c.creator}));
 return <main className="shell society-shell"><section className="society-masthead"><span className="eyebrow">AREA / SOCIETY</span><h1>Find your <em>people.</em><br/>Build your corner.</h1><p>Communities are where the street becomes smaller. Gather around the things you love, argue over what matters and build something with people who get it.</p></section>
 <div className="section-rule"><span>THE SOCIETY</span><span>BUILT BY CITIZENS</span></div>
 <SocietyHub communities={communities} memberIds={memberIds} currentUserId={currentUserId} signedIn={signedIn}/>
 <footer className="site-footer"><span>AREA / SOCIETY</span><span>Different corners. One society.</span><Link href="/">Back to the street ↗</Link></footer></main>;
}