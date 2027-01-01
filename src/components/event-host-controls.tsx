"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionState } from "@/lib/use-area-action-state";

type Props = {
  event: { id:string; title:string; description:string; event_type:string; starts_at:string; ends_at:string|null; location_label:string };
};
const toInput = (value:string|null) => {
  if (!value) return "";
  return new Date(Date.parse(value) + 60*60*1000).toISOString().slice(0,16);
};
const toISO = (value:string) => new Date(`${value.length===16?value+":00":value}+01:00`).toISOString();

export default function EventHostControls({event}:Props) {
  const router=useRouter();
  const [editing,setEditing]=useState(false);
  const [title,setTitle]=useState(event.title);
  const [description,setDescription]=useState(event.description||"");
  const [type,setType]=useState(event.event_type);
  const [starts,setStarts]=useState(toInput(event.starts_at));
  const [ends,setEnds]=useState(toInput(event.ends_at));
  const [location,setLocation]=useState(event.location_label||"");
  const action=useAreaActionState();
  const [confirmCancel,setConfirmCancel]=useState(false);

  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();if(!action.begin("Saving event changes…"))return;
    try {
      const {error}=await createClient().rpc("update_area_event",{
        p_event_id:event.id,p_title:title.trim(),p_description:description.trim(),p_event_type:type,
        p_starts_at:toISO(starts),p_ends_at:ends?toISO(ends):null,p_location_label:location.trim()
      });
      if(error)throw error;
      setEditing(false);action.succeed("Event details updated.");router.refresh();
    } catch(e) {action.fail(e,"Could not update this event.");}
  }
  async function cancel() {
    if(!confirmCancel){setConfirmCancel(true);return;}
    action.begin("Cancelling event…");
    try {
      const {error}=await createClient().rpc("cancel_area_event",{p_event_id:event.id});
      if(error)throw error;
      setConfirmCancel(false);action.succeed("Event cancelled. Attendees will be notified.");router.refresh();
    } catch(e) {action.fail(e,"Could not cancel this event.");}
  }
  return <div className="event-host-controls">
    <div className="event-host-actions">
      <button className="btn" type="button" aria-expanded={editing} onClick={()=>{setEditing(v=>!v);action.reset();}}> {editing?"Close editor":"Manage event"} </button>
      <button className="btn" type="button" disabled={action.busy} onClick={()=>void cancel()}>{action.busy?"Working…":confirmCancel?"Confirm cancellation":"Cancel event"}</button>
      {confirmCancel&&<small role="status">Confirm to notify attendees that this event is cancelled.</small>}
    </div>
    <AreaActionFeedback state={action.state} />
    {editing&&<form className="event-edit-form" onSubmit={save}>
      <label>EVENT TITLE<input aria-label="Event title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} minLength={4} required/></label>
      <label>EVENT TYPE<select value={type} onChange={e=>setType(e.target.value)}><option value="community">Community gathering</option><option value="watch_party">Watch party</option><option value="meetup">Meet-up</option><option value="online">Online</option><option value="campus">Campus</option><option value="other">Other</option></select></label>
      <label>STARTS (LAGOS TIME)<input aria-label="Event starts in Lagos time" type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)} required/></label>
      <label>ENDS (OPTIONAL)<input aria-label="Event ends in Lagos time" type="datetime-local" value={ends} onChange={e=>setEnds(e.target.value)}/></label>
      <label>LOCATION / LINK<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={160}/></label>
      <label>DESCRIPTION<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1200} rows={3}/></label>
      <button className="btn primary" type="submit" disabled={action.busy||title.trim().length<4||!starts}>{action.busy?"Saving…":"Save changes"}</button>
    </form>}
  </div>;
}
