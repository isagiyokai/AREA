"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import EventHostControls from "@/components/event-host-controls";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionRegistry } from "@/lib/use-area-action-state";
type Community={id:string;name:string;slug:string};
type EventRow={id:string;title:string;description:string;event_type:string;starts_at:string;ends_at:string|null;location_label:string;community_id:string|null;created_by:string;cancelled_at:string|null;chronicle_entry_id?:string|null;creator:{username:string;display_name:string}|null;community:{name:string;slug:string}|null;going_count:number;interested_count:number};
type RSVP={event_id:string;status:"going"|"interested"};
const typeLabel:Record<string,string>={community:"Community",watch_party:"Watch party",meetup:"Meet-up",online:"Online",campus:"Campus",other:"Other",hangout:"Open hangout"};
const dateLabel=(v:string)=>new Date(v).toLocaleString("en-NG",{timeZone:"Africa/Lagos",weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"});
const lagosDateTimeToISO=(value:string)=>{const normalized=value.length===16?`${value}:00`:value;return new Date(`${normalized}+01:00`).toISOString();};
const lagosNowInputValue=()=>new Date(Date.now()+60*60*1000).toISOString().slice(0,16);
export default function EventsBoard({events,communities,myRsvps,currentUserId,signedIn,loadError=null,hostEligibility=null}:{events:EventRow[];communities:Community[];myRsvps:RSVP[];currentUserId:string|null;signedIn:boolean;loadError?:string|null;hostEligibility?:string|null}){
 const router=useRouter();const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[eventType,setEventType]=useState("community"),[startsAt,setStartsAt]=useState(""),[endsAt,setEndsAt]=useState(""),[location,setLocation]=useState(""),[communityId,setCommunityId]=useState("");
 const [rsvps,setRsvps]=useState<Record<string,"going"|"interested">>(Object.fromEntries(myRsvps.map(r=>[r.event_id,r.status])));
 const [counts,setCounts]=useState<Record<string,{going:number;interested:number}>>(Object.fromEntries(events.map(e=>[e.id,{going:e.going_count,interested:e.interested_count}])));
 const actions=useAreaActionRegistry();
 const [recapDrafts,setRecapDrafts]=useState<Record<string,string>>({}),[recapOpen,setRecapOpen]=useState<string|null>(null);
 async function createEvent(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!signedIn){router.push("/login");return;}
  const key="event:create";if(!actions.begin(key,"Publishing your gathering…"))return;
  try{
   const startsAtISO=lagosDateTimeToISO(startsAt);
   if(!Number.isFinite(Date.parse(startsAtISO))||Date.parse(startsAtISO)<=Date.now())throw new Error("Choose a start time in the future (Lagos time).");
   const endsAtISO=endsAt?lagosDateTimeToISO(endsAt):null;
   if(endsAtISO&&(!Number.isFinite(Date.parse(endsAtISO))||Date.parse(endsAtISO)<=Date.parse(startsAtISO)))throw new Error("The end time must be later than the start time.");
   const sb=createClient();const {data,error}=await sb.rpc("create_area_event",{p_title:title.trim(),p_description:description.trim(),p_event_type:eventType,p_starts_at:startsAtISO,p_ends_at:endsAtISO,p_location_label:location.trim(),p_community_id:communityId||null});
   if(error)throw error;if(!data)throw new Error("AREA did not confirm the event. Check the calendar before retrying.");
   actions.succeed(key,"Event created. The street can find it now.");setTitle("");setDescription("");setStartsAt("");setEndsAt("");setLocation("");setCommunityId("");router.refresh();
  }catch(e){actions.fail(key,e,"Could not create this gathering. Check the calendar before trying again.");}
 }
 async function shareEvent(event:EventRow){
  const key="event:share:"+event.id;if(!actions.begin(key,"Preparing your invite…"))return;
  const url=window.location.origin+"/events#event-"+event.id;
  try{
   if(navigator.share){await navigator.share({title:event.title,text:event.description||"Join this AREA gathering.",url});actions.succeed(key,"Invite shared.");}
   else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);actions.succeed(key,"Invite link copied. Send it to your people.");}
   else actions.succeed(key,"Copy this invite link: "+url);
  }catch(error){if(error instanceof Error&&error.name==="AbortError"){actions.cancel(key);return;}actions.fail(key,error,"Could not share this invite. Copy its link from the address bar.");}
 }
 async function shareEventToCommons(event:EventRow){
  if(!signedIn||!currentUserId){router.push("/login");return;}
  const key="event:commons:"+event.id;
  if(event.community_id){actions.fail(key,new Error("Community-only invite"),"Community-only invites cannot be shared into the public Commons.");return;}
  if(event.cancelled_at){actions.fail(key,new Error("Cancelled invite"),"Cancelled invites cannot be shared.");return;}
  if(!actions.begin(key,"Sharing the invite to Commons…"))return;
  try{
   const sb=createClient();const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Your session changed. Sign in again.");
   const url=window.location.origin+"/events#event-"+event.id;const body="AREA invite: "+event.title+" · "+dateLabel(event.starts_at)+" · "+url;
   const {error}=await sb.from("area_society_chat_messages").insert({sender_id:user.id,body});if(error)throw error;
   actions.succeed(key,"Invite shared to Commons.");router.push("/society/chat");
  }catch(e){actions.fail(key,e,"Could not confirm that the invite reached Commons. Check the chat before trying again.");}
 }
 async function publishRecap(event:EventRow){
  const recap=(recapDrafts[event.id]??"").trim(),key="event:recap:"+event.id;
  if(recap.length<20){actions.fail(key,new Error("Recap too short"),"A Chronicle recap needs at least 20 characters.");return;}
  if(!actions.begin(key,"Recording this gathering…"))return;
  try{
   const {data,error}=await createClient().rpc("publish_area_event_chronicle",{p_event_id:event.id,p_recap:recap});
   if(error)throw error;if(!data)throw new Error("The Chronicle did not confirm the recap.");
   actions.succeed(key,"The gathering has been recorded in the Living Chronicle.");setRecapOpen(null);router.refresh();
  }catch(e){actions.fail(key,e,"Could not record this gathering. Check Chronicle before retrying.");}
 }
 async function setRSVP(eventId:string,status:"going"|"interested"){
  if(!signedIn||!currentUserId){router.push("/login");return;}
  const key="event:rsvp:"+eventId;if(!actions.begin(key,"Updating your RSVP…"))return;
  const sb=createClient(),current=rsvps[eventId];
  const applyConfirmed=(confirmed:"going"|"interested"|null)=>{
   setRsvps(v=>{const next={...v};if(confirmed===null)delete next[eventId];else next[eventId]=confirmed;return next;});
   setCounts(v=>{const old=v[eventId]??{going:0,interested:0},next={...old};if(current)next[current]=Math.max(0,next[current]-1);if(confirmed)next[confirmed]+=1;return {...v,[eventId]:next};});
  };
  try{
   const result=current===status
    ?await sb.from("area_event_rsvps").delete().eq("event_id",eventId).eq("user_id",currentUserId)
    :await sb.from("area_event_rsvps").upsert({event_id:eventId,user_id:currentUserId,status},{onConflict:"event_id,user_id"});
   if(result.error){
    const {data:confirmed,error:readError}=await sb.from("area_event_rsvps").select("status").eq("event_id",eventId).eq("user_id",currentUserId).maybeSingle();
    if(readError){actions.fail(key,readError,"We couldn't confirm your RSVP. Refresh this event before trying again.");return;}
    const actual=(confirmed?.status==="going"||confirmed?.status==="interested")?confirmed.status:null;
    if(actual===(current===status?null:status)){applyConfirmed(actual);actions.succeed(key,"Your RSVP is saved.");return;}
    throw result.error;
   }
   applyConfirmed(current===status?null:status);
   actions.succeed(key,current===status?"Your RSVP has been removed.":status==="going"?"You're on the going list.":"You're marked as interested.");
  }catch(e){actions.fail(key,e,"Could not update your RSVP. Refresh the event before retrying.");}
 }
 const now=Date.now();const upcoming=events.filter(e=>new Date(e.starts_at).getTime()>=now);const past=events.filter(e=>new Date(e.starts_at).getTime()<now).slice(0,12);
 function EventCard({event}:{event:EventRow}){const mine=rsvps[event.id];const tally=counts[event.id]??{going:event.going_count,interested:event.interested_count};const started=new Date(event.starts_at).getTime()<=now;const ended=event.ends_at?new Date(event.ends_at).getTime()<now:started&&new Date(event.starts_at).getTime()+3*60*60*1000<now;const status=event.cancelled_at?"CANCELLED":ended?"PAST":started?"LIVE":"UPCOMING";const canRecord=currentUserId===event.created_by&&ended&&!event.cancelled_at&&!event.community_id;return <article className="event-card" id={"event-"+event.id}><div className="event-card-top"><span className="mini-label">{typeLabel[event.event_type]??"AREA EVENT"}</span><span className={ended?"event-status event-past":"event-status"}>{status}</span></div><h3>{event.title}</h3><p className="event-description">{event.description||"A gathering on the AREA calendar."}</p><div className="event-date"><span>WHEN</span><strong>{dateLabel(event.starts_at)}</strong>{event.ends_at&&<small>Ends {dateLabel(event.ends_at)}</small>}</div>{event.location_label&&<div className="event-location"><span>{event.event_type==="online"?"WHERE / LINK":"MEETING POINT"}</span><strong>{event.location_label}</strong></div>}<div className="event-card-meta"><span>Hosted by <strong>{event.creator?.username?<Link href={"/u/"+encodeURIComponent(event.creator.username)}>{event.creator.display_name||event.creator.username}</Link>:event.creator?.display_name||"AREA citizen"}</strong></span>{event.community&&<Link href={"/society/"+encodeURIComponent(event.community.slug)}>{event.community.name} ↗</Link>}</div>{currentUserId===event.created_by&&!event.cancelled_at&&!started&&<EventHostControls event={event}/>}<div className="event-rsvp-row"><span><strong>{tally.going}</strong> going · <strong>{tally.interested}</strong> interested</span><div><button type="button" className="event-share-button" disabled={!!event.cancelled_at||actions.isBusy("event:share:"+event.id)} onClick={()=>void shareEvent(event)}>{actions.isBusy("event:share:"+event.id)?"Sharing…":"Share invite ↗"}</button>{signedIn&&!event.community_id&&!event.cancelled_at&&<button type="button" className="event-share-button" disabled={actions.isBusy("event:commons:"+event.id)} onClick={()=>void shareEventToCommons(event)}>{actions.isBusy("event:commons:"+event.id)?"Sharing…":"Share to Commons"}</button>}<button className={mine==="going"?"btn primary":"btn"} disabled={!!loadError||actions.isBusy("event:rsvp:"+event.id)||started||ended||!!event.cancelled_at} onClick={()=>void setRSVP(event.id,"going")}>{mine==="going"?"Going ✓":"I'm going"}</button><button className={mine==="interested"?"btn primary":"btn"} disabled={!!loadError||actions.isBusy("event:rsvp:"+event.id)||started||ended||!!event.cancelled_at} onClick={()=>void setRSVP(event.id,"interested")}>{mine==="interested"?"Interested ✓":"Interested"}</button></div></div>{canRecord&&(event.chronicle_entry_id?<p className="event-chronicle-link"><Link href={"/chronicle#chronicle-"+event.chronicle_entry_id}>Recorded in the Living Chronicle ↗</Link></p>:<div className="event-recap-panel"><button type="button" className="text-action" onClick={()=>setRecapOpen(recapOpen===event.id?null:event.id)}>{recapOpen===event.id?"Close recap":"Record the moment in Chronicle ↗"}</button>{recapOpen===event.id&&<form onSubmit={e=>{e.preventDefault();void publishRecap(event);}}><p className="notice">Host-confirmed memory, not an attendance claim. At least two citizens must have RSVP'd going.</p><textarea value={recapDrafts[event.id]??""} onChange={e=>setRecapDrafts(v=>({...v,[event.id]:e.target.value}))} maxLength={1200} rows={4} placeholder="What happened? What should the street remember?"/><div className="event-recap-actions"><span>{(recapDrafts[event.id]??"").length}/1200</span><button className="btn primary" type="submit" disabled={actions.isBusy("event:recap:"+event.id)||(recapDrafts[event.id]??"").trim().length<20}>{actions.isBusy("event:recap:"+event.id)?"Recording…":"Publish to Chronicle"}</button></div></form>}</div>)}</article>;}
 return <div className="events-layout">{loadError&&<p className="error" role="alert">{loadError} No event or RSVP action was submitted.</p>}<AreaActionFeedback state={actions.latest} />
 <section className="events-list"><div className="society-section-head"><div><span className="mini-label">WHAT'S HAPPENING</span><h2>Upcoming in AREA</h2></div><span>{upcoming.length} upcoming</span></div>{!loadError&&!upcoming.length?<div className="society-empty"><strong>The calendar is open.</strong><p>No upcoming events yet. Start the first gathering and give people a reason to show up.</p></div>:<div className="events-grid">{upcoming.map(e=><EventCard key={e.id} event={e}/>)}</div>}
 {past.length>0&&<><div className="society-section-head events-past-head"><div><span className="mini-label">THE ARCHIVE</span><h2>Recently happened</h2></div><span>{past.length} events</span></div><div className="events-grid">{past.map(e=><EventCard key={e.id} event={e}/>)}</div></>}</section>
 <aside id="event-create" className="event-create-panel"><span className="mini-label">PUT SOMETHING ON</span><h2>Bring people together.</h2><p>Watch parties, campus gatherings, online sessions, meet-ups and community events. Give people the details and let them decide to show up.</p><div className="event-quick-invites"><span className="mini-label">QUICK INVITE IDEAS</span><p>Pick a starting point. Everyone on the Street can discover an open invite.</p><div className="event-quick-invite-grid">{[
 {label:"Picnic",title:"Anyone up for a picnic?",description:"A relaxed picnic. Bring something small if you can, meet new people and spend a few hours outside."},
 {label:"Food run",title:"Who is down for a food run?",description:"Let's find somewhere good to eat, meet up and split the gist."},
 {label:"Walk & gist",title:"Anyone up for a walk and gist?",description:"A casual walk with no pressure. Come as you are and meet a few AREA citizens."},
 {label:"Games",title:"Who wants a games day?",description:"Board games, cards or outdoor games. Suggest a place and let's organise it."},
].map(item=><button type="button" key={item.label} onClick={()=>{setEventType("hangout");setTitle(item.title);setDescription(item.description);}}>{item.label}<span>↗</span></button>)}</div></div><form onSubmit={createEvent}><label>EVENT TITLE<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} minLength={4} required placeholder="e.g. Anyone up for a picnic this weekend?"/></label><label>EVENT TYPE<select value={eventType} onChange={e=>setEventType(e.target.value)}><option value="community">Community gathering</option><option value="hangout">Casual hangout / open invite</option><option value="watch_party">Watch party</option><option value="meetup">Meet-up</option><option value="online">Online</option><option value="campus">Campus</option><option value="other">Other</option></select></label><label>STARTS (LAGOS TIME)<input type="datetime-local" min={lagosNowInputValue()} value={startsAt} onChange={e=>setStartsAt(e.target.value)} required/></label><label>ENDS (OPTIONAL · LAGOS TIME)<input type="datetime-local" min={startsAt||lagosNowInputValue()} value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label><label>LOCATION OR MEETING LINK<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={160} placeholder="Venue, city or online link"/></label><label>COMMUNITY (OPTIONAL)<select value={communityId} onChange={e=>setCommunityId(e.target.value)}><option value="">Open to the street</option>{communities.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>DESCRIPTION<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1200} rows={4} placeholder="What are we doing, who is welcome, and what should people bring?"/></label><button className="btn primary" type="submit" disabled={!!loadError||!!hostEligibility||actions.isBusy("event:create")||title.trim().length<4||!startsAt}>{actions.isBusy("event:create")?"Publishing…":"Publish event ↗"}</button>{!signedIn&&<small>Sign in and complete your AREA entry to host an event.</small>}{signedIn&&hostEligibility&&<small className="notice" role="status">{hostEligibility} <Link href="/territories">View territories ↗</Link></small>}{loadError&&<small className="notice">Hosting is paused until AREA can verify your access.</small>}</form></aside></div>;
}