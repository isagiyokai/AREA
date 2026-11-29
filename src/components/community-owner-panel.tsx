"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function CommunityOwnerPanel({communityId,initialName,initialDescription,initialRules}:{communityId:string;initialName:string;initialDescription:string;initialRules:string}){
 const router=useRouter();
 const [open,setOpen]=useState(false);
 const [name,setName]=useState(initialName);
 const [description,setDescription]=useState(initialDescription);
 const [rules,setRules]=useState(initialRules);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  const {error:saveError}=await createClient().rpc("update_area_community_settings",{p_community_id:communityId,p_name:name.trim(),p_description:description.trim(),p_rules:rules.trim()});
  if(saveError)setError(saveError.message);
  else{setNotice("Community identity and rules updated.");setOpen(false);router.refresh();}
  setBusy(false);
 }
 return <section style={{margin:"16px 0",padding:"13px 15px",border:"1px solid var(--line)",background:"var(--paper)"}}>
  <button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} style={{width:"100%",display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,border:0,background:"transparent",padding:0,textAlign:"left",cursor:"pointer"}}>
   <span><span className="mini-label">FOUNDER CONTROLS</span><strong style={{display:"block",font:"700 15px Georgia,serif",marginTop:5}}>Community identity & rules</strong></span>
   <span style={{font:"11px 'Courier New',monospace",color:"var(--accent)"}}>{open?"CLOSE −":"EDIT +"}</span>
  </button>
  {notice&&<p role="status" style={{color:"var(--green)",fontSize:11}}>{notice}</p>}
  {open&&<form onSubmit={save} style={{display:"grid",gap:11,marginTop:14}}>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>COMMUNITY NAME<input value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={48} required style={{width:"100%",padding:10,border:"1px solid var(--line)",background:"var(--bg)",color:"var(--ink)"}}/></label>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>DESCRIPTION<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={280} rows={3} style={{width:"100%",padding:10,border:"1px solid var(--line)",background:"var(--bg)",color:"var(--ink)",font:"13px Arial,sans-serif"}}/></label>
   <label style={{display:"grid",gap:5,font:"10px 'Courier New',monospace",color:"var(--muted)"}}>COMMUNITY RULES<textarea value={rules} onChange={e=>setRules(e.target.value)} maxLength={1200} rows={5} placeholder={"1. Respect the room.\n2. Keep discussion relevant.\n3. No threats, doxxing or harassment."} style={{width:"100%",padding:10,border:"1px solid var(--line)",background:"var(--bg)",color:"var(--ink)",font:"13px/1.5 Arial,sans-serif"}}/></label>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><small style={{color:"var(--muted)",fontSize:10}}>URL name stays fixed so existing links keep working.</small><button className="btn primary" type="submit" disabled={busy||name.trim().length<3}>{busy?"Saving…":"Save changes"}</button></div>
   {error&&<p role="alert" style={{color:"var(--accent)",fontSize:11,margin:0}}>{error}</p>}
  </form>}
 </section>;
}
