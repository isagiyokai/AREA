import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import EventsBoard from "@/components/events-board";
import { isExpectedNoSessionError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
type EventRow={id:string;title:string;description:string;event_type:string;starts_at:string;ends_at:string|null;location_label:string;community_id:string|null;created_by:string;cancelled_at:string|null;chronicle_entry_id?:string|null;creator:{username:string;display_name:string}|{username:string;display_name:string}[]|null;community:{name:string;slug:string}|{name:string;slug:string}[]|null};
export default async function EventsPage(){
 const supabase=await createClient();let currentUserId:string|null=null;let loadError:string|null=null;let hostEligibility:string|null=null;
 if(supabase){const {data:{user},error:authError}=await supabase.auth.getUser();if(authError&&!isExpectedNoSessionError(authError))loadError="Your session could not be verified. Refresh before responding to or creating a gathering.";currentUserId=user?.id??null;}
 let raw:EventRow[]=[];let communities:{id:string;name:string;slug:string}[]=[];let myRsvps:{event_id:string;status:"going"|"interested"}[]=[];
 if(!supabase)loadError="The AREA calendar could not connect. Refresh the page to try again."; 
 if(supabase){
  const now=new Date().toISOString();const selection="id,title,description,event_type,starts_at,ends_at,location_label,community_id,created_by,cancelled_at,creator:profiles!area_events_created_by_fkey(username,display_name),community:area_communities!area_events_community_id_fkey(name,slug)";
  const [upcomingRows,pastRows]=await Promise.all([supabase.from("area_events").select(selection).gte("starts_at",now).order("starts_at",{ascending:true}).limit(60),supabase.from("area_events").select(selection).lt("starts_at",now).order("starts_at",{ascending:false}).limit(12)]);
  if(upcomingRows.error||pastRows.error)loadError="The event calendar could not be fully loaded. Refresh before creating or responding to a gathering."; 
  raw=[...(upcomingRows.data??[]),...(pastRows.data??[])] as unknown as EventRow[];
  if(currentUserId){
   const [memberships,profile,penances,activeTerritories]=await Promise.all([
    supabase.from("area_community_members").select("community_id").eq("user_id",currentUserId),
    supabase.from("profiles").select("area_entry_tier").eq("id",currentUserId).maybeSingle(),
    supabase.from("citizen_penances").select("ends_at").eq("user_id",currentUserId).gt("ends_at",new Date().toISOString()).limit(1),
    supabase.from("agbero_territories").select("id").eq("active",true).limit(1)
   ]);
   if(memberships.error||profile.error||penances.error||activeTerritories.error)loadError="Your hosting eligibility could not be checked. Refresh before publishing an event."; 
   const memberCommunityIds=(memberships.data??[]).map(row=>row.community_id);
   if(memberCommunityIds.length){const {data:communityRows,error}=await supabase.from("area_communities").select("id,name,slug").in("id",memberCommunityIds).order("name");if(error)loadError="Your community list could not be loaded. Refresh before publishing an event.";communities=(communityRows??[]) as typeof communities;}
   const ids=raw.map(e=>e.id);
   if(ids.length){const {data:rows,error}=await supabase.from("area_event_rsvps").select("event_id,status").eq("user_id",currentUserId).in("event_id",ids);if(error)loadError="Your RSVP status could not be loaded. Refresh before responding to a gathering.";myRsvps=(rows??[]) as typeof myRsvps;}
   if(!profile.data?.area_entry_tier)hostEligibility="Complete your AREA entry before hosting a gathering."; 
   else if((penances.data??[]).length)hostEligibility="You cannot host while an active penance is in effect."; 
   else if((activeTerritories.data??[]).length){
    const [membership,owned]=await Promise.all([
     supabase.from("agbero_memberships").select("id").eq("citizen_id",currentUserId).eq("status","inside").limit(1),
     supabase.from("agbero_territories").select("id").eq("owner_id",currentUserId).eq("active",true).limit(1)
    ]);
    if(membership.error||owned.error)loadError="Your territory access could not be checked. Refresh before publishing an event."; 
    else if(!(membership.data??[]).length&&!(owned.data??[]).length)hostEligibility="Enter an active territory first. Event hosting opens once you are inside a territory or own one."; 
   }
  }
 }
 const eventIds=raw.map(event=>event.id);
 const chronicleResult=supabase&&eventIds.length?await supabase.from("area_chronicle_entries").select("id,event_id").eq("status","published").in("event_id",eventIds):{data:[],error:null};
 if(chronicleResult.error)loadError="Gathering history could not be loaded. Refresh to see complete event details."; 
 const chronicleRows=chronicleResult.data??[];const chronicleByEvent=new Map(chronicleRows.filter(row=>row.event_id).map(row=>[row.event_id as string,row.id]));
 const countResult=supabase?await supabase.rpc("get_area_event_counts"):{data:[],error:null};
 if(countResult.error)loadError="Gathering attendance counts could not be loaded. Refresh to see accurate participation."; 
 type EventCountRow={event_id:string;going_count:number;interested_count:number};const countRows=(countResult.data??[]) as EventCountRow[];const countMap=new Map(countRows.map((row:EventCountRow)=>[row.event_id,{going:Number(row.going_count),interested:Number(row.interested_count)}]));
 const events=raw.map(e=>{const tally=countMap.get(e.id)??{going:0,interested:0};return {...e,chronicle_entry_id:chronicleByEvent.get(e.id)??null,creator:Array.isArray(e.creator)?e.creator[0]??null:e.creator,community:Array.isArray(e.community)?e.community[0]??null:e.community,going_count:tally.going,interested_count:tally.interested};});
 return <main className="shell events-shell"><section className="events-masthead"><span className="eyebrow">AREA / WHAT'S ON</span><h1>Don't just scroll.<br/><em>Show up.</em></h1><p>Watch parties, campus gatherings, meet-ups, online sessions and community events. The street is better when people actually meet around something.</p></section>
 <div className="section-rule"><span>THE AREA CALENDAR</span><span>HOSTED BY CITIZENS</span></div>
 <EventsBoard events={events} communities={communities} myRsvps={myRsvps} currentUserId={currentUserId} signedIn={!!currentUserId} loadError={loadError} hostEligibility={hostEligibility}/>
 <footer className="site-footer"><span>AREA / EVENTS</span><span>Make something happen.</span><Link href="/">Back to the street ↗</Link></footer></main>;
}