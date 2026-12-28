import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DirectMessageThread from "@/components/direct-message-thread";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
type Message={id:string;sender_id:string;recipient_id:string;body:string;created_at:string;read_at:string|null};
export default async function DirectConversation({params}:{params:Promise<{username:string}>}){
 const {username}=await params;const supabase=await createClient();if(!supabase)throw new Error("We couldn't connect to private messages. Refresh to try again.");
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError&&!isExpectedNoSessionError(authError))throwAreaLoadError(authError,"your account session");
 if(!user)redirect("/login");
 const {data:recipient,error:recipientError}=await supabase.from("profiles").select("id,username,display_name").eq("username",username.toLowerCase()).maybeSingle();
 throwAreaLoadError(recipientError,"the conversation recipient");
 if(!recipient||recipient.id===user.id)notFound();
 const {data:canMessage,error:canMessageError}=await supabase.rpc("can_exchange_messages",{p_other_id:recipient.id});
 throwAreaLoadError(canMessageError,"private-message permissions");
 const pair="and(sender_id.eq."+user.id+",recipient_id.eq."+recipient.id+"),and(sender_id.eq."+recipient.id+",recipient_id.eq."+user.id+")";
 const {data,error}=await supabase.from("direct_messages").select("id,sender_id,recipient_id,body,created_at,read_at").or(pair).order("created_at",{ascending:true}).limit(300);
 throwAreaLoadError(error,"this private conversation");
 if(canMessage){const {error:readError}=await supabase.from("direct_messages").update({read_at:new Date().toISOString()}).eq("sender_id",recipient.id).eq("recipient_id",user.id).is("read_at",null);if(readError)console.error("AREA private conversation read receipt failed:",readError.message);}
 return <main className="shell messages-shell"><section className="messages-intro compact"><span className="eyebrow">AREA / DIRECT LINE</span><h1>Private conversation.</h1><p>Between you and @{recipient.username}.</p></section>{canMessage?<DirectMessageThread userId={user.id} recipientId={recipient.id} recipientName={recipient.display_name} recipientUsername={recipient.username} initialMessages={(data??[]) as Message[]}/>:<section className="dm-blocked-notice"><strong>This conversation is unavailable.</strong><p>One of you has blocked the other. Private messages are disabled between these accounts.</p><Link href={"/u/"+encodeURIComponent(recipient.username)}>Return to profile ↗</Link></section>}<footer className="site-footer"><span>AREA © 2026</span><span>Private means private.</span><Link href="/messages">Back to inbox ↗</Link></footer></main>;
}
