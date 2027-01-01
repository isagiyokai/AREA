"use client";
import Link from "next/link";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import AreaActionFeedback from "@/components/area-action-feedback";
import { useAreaActionState } from "@/lib/use-area-action-state";
type Citizen={id:string;username:string;display_name:string;area_class:string|null;area_grade:string|null};
type Message={id:string;sender_id:string;body:string;created_at:string;sender:Citizen|null};
function renderCommonsBody(value:string){return value.split(/(https?:\/\/[^\s]+)/gi).map((part,index)=>/^https?:\/\//i.test(part)?<a className="society-chat-link" href={part} target="_blank" rel="noreferrer" key={index}>{part}</a>:<span key={index}>{part}</span>);}
export default function SocietyChat({currentUserId,currentUser,initialMessages}:{currentUserId:string;currentUser:Citizen;initialMessages:Message[]}){
 const [messages,setMessages]=useState(initialMessages),[draft,setDraft]=useState("");const action=useAreaActionState();
 const listRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{const node=listRef.current;if(node)node.scrollTop=node.scrollHeight;},[messages.length]);
 useEffect(()=>{
  const supabase=createClient();
  const channel=supabase.channel("area-society-commons")
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"area_society_chat_messages"},async payload=>{
    const row=payload.new as Omit<Message,"sender">;
    setMessages(current=>current.some(message=>message.id===row.id)?current:[...current,{...row,sender:row.sender_id===currentUserId?currentUser:null}]);
    if(row.sender_id!==currentUserId){
     const {data}=await supabase.from("profiles").select("id,username,display_name,area_class,area_grade").eq("id",row.sender_id).maybeSingle();
     if(data)setMessages(current=>current.map(message=>message.id===row.id?{...message,sender:data as Citizen}:message));
    }
   }).subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[currentUserId,currentUser]);
 async function send(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const body=draft.trim();if(!body||action.busy)return;
  if(body.length>1500){action.fail(new Error("Message too long"),"Keep it under 1,500 characters.");return;}
  if(!action.begin("Sending your message to the Commons…"))return;
  try{
   const supabase=createClient();const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError)throw authError;if(!user||user.id!==currentUserId)throw new Error("Your session changed. Sign in again.");
   const {data,error}=await supabase.from("area_society_chat_messages").insert({sender_id:currentUserId,body}).select("id,sender_id,body,created_at").single();
   if(error)throw error;if(!data?.id)throw new Error("The Commons did not confirm your message.");
   setMessages(current=>current.some(message=>message.id===data.id)?current:[...current,{...data,sender:currentUser}]);
   setDraft("");action.succeed("Message sent to the Commons.");
  }catch(reason){action.fail(reason,"Could not confirm your message. Check the Commons before trying again; it may already have been sent.");}
 }
 return <><div className="society-chat-messages" ref={listRef} role="log" aria-label="Public society conversation" aria-live="polite" aria-relevant="additions">
  {!messages.length?<div className="society-chat-empty"><strong>The room is open.</strong><p>Bring the first topic. Someone from another corner might have something to say.</p></div>:messages.map(message=><article className={"society-chat-message "+(message.sender_id===currentUserId?"mine":"")} key={message.id}>
   <div className="society-chat-meta">{message.sender?<><Link href={"/u/"+encodeURIComponent(message.sender.username)}>{message.sender.display_name}</Link><span>@{message.sender.username}</span>{message.sender.area_class&&<b>{message.sender.area_class}{message.sender.area_grade?" · "+message.sender.area_grade:""}</b>}</>:<span>AREA citizen</span>}</div>
   <p className="society-chat-message-body">{renderCommonsBody(message.body)}</p><time>{new Date(message.created_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</time>
  </article>)}
 </div><form className="society-chat-compose" onSubmit={send}><div className="society-chat-compose-heading"><label htmlFor="commons-message">SHARE WITH THE WHOLE SOCIETY</label><Link href="/">Create a Street post ↗</Link></div><textarea id="commons-message" aria-label="Write a message to the Commons" value={draft} onChange={event=>setDraft(event.target.value)} maxLength={1500} rows={2} placeholder="Write a message everyone in AREA can see…"/><div className="society-chat-compose-foot"><span>{draft.length}/1500 · Public room · Keep it human</span><button className="btn primary" disabled={action.busy||!draft.trim()}>{action.busy?"Sending…":"Send to the Commons ↗"}</button></div><AreaActionFeedback state={action.state} /></form></>;
}
