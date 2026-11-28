import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SocietyChat from "@/components/society-chat";
export const dynamic="force-dynamic";
type ChatMessage={id:string;sender_id:string;body:string;created_at:string};
type Citizen={id:string;username:string;display_name:string;area_class:string|null;area_grade:string|null};
export default async function SocietyChatPage(){
 const supabase=await createClient();
 if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login");
 const {data:profile}=await supabase.from("profiles").select("id,username,display_name,area_class,area_grade").eq("id",user.id).maybeSingle();
 if(!profile)redirect("/login");
 const {data:raw,error}=await supabase.from("area_society_chat_messages").select("id,sender_id,body,created_at").order("created_at",{ascending:false}).limit(100);
 if(error)console.error("AREA society chat load failed:",error.message);
 const rows=((raw??[]) as ChatMessage[]).reverse();
 const ids=[...new Set(rows.map(row=>row.sender_id))];
 const {data:profiles}=ids.length?await supabase.from("profiles").select("id,username,display_name,area_class,area_grade").in("id",ids):{data:[] as Citizen[]};
 const people=new Map(((profiles??[]) as Citizen[]).map(person=>[person.id,person]));
 const initialMessages=rows.map(row=>({...row,sender:people.get(row.sender_id)??null}));
 return <main className="shell society-chat-shell">
  <header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><nav className="nav"><Link href="/">The street</Link><Link href="/society">Society</Link><Link className="nav-current" href="/society/chat">The Commons</Link><Link href="/messages">Private line</Link><Link href="/events">Events</Link></nav><div className="top-actions"><Link className="account-link" href="/account">My account</Link></div></header>
  <section className="society-chat-masthead"><span className="eyebrow">AREA / THE COMMONS</span><h1>Different corners.<br/><em>One conversation.</em></h1><p>A shared public room for the whole society. Communities keep their own spaces, but the street doesn't stop at their borders. Meet people from other corners and talk.</p></section>
  <section className="society-chat-panel"><div className="society-chat-head"><strong>The Commons</strong><span>OPEN TO ALL AREA CITIZENS</span></div><SocietyChat currentUserId={user.id} currentUser={profile as Citizen} initialMessages={initialMessages}/></section>
  <p className="society-chat-note">Messages are public to signed-in citizens. Blocking someone hides their messages from your view. Active penance pauses posting; ordinary disagreement and banter remain part of the street.</p>
  <footer className="site-footer"><span>AREA / THE COMMONS</span><span>One society. Many corners.</span><Link href="/society">Back to Society ↗</Link></footer>
 </main>;
}
