import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import CommunityInviteAccept from "@/components/community-invite-accept";
export const dynamic="force-dynamic";
type InvitePreview={community_name:string;community_slug:string;community_description:string;founder_username:string|null;expires_at:string};
export default async function CommunityInvitePage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 const supabase=await createClient();
 let preview:InvitePreview|null=null;
 let signedIn=false;
 if(supabase){
  const [{data:{user}},{data}]=await Promise.all([
   supabase.auth.getUser(),
   supabase.rpc("preview_area_community_invite",{p_invite_token:token})
  ]);
  signedIn=!!user;
  const row=Array.isArray(data)?data[0]??null:data??null;
  if(row?.community_name&&row?.community_slug)preview=row as InvitePreview;
 }
 return <main className="shell society-shell"><header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><nav className="nav"><Link href="/society">Society</Link><Link href="/explore">Explore</Link></nav><div className="top-actions"><Link className="account-link" href="/account">My account</Link></div></header><CommunityInviteAccept token={token} preview={preview} signedIn={signedIn}/></main>;
}
