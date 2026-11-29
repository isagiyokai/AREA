import Link from "next/link";
import CommunityInviteAccept from "@/components/community-invite-accept";
export const dynamic="force-dynamic";
export default async function CommunityInvitePage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 return <main className="shell society-shell"><header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><nav className="nav"><Link href="/society">Society</Link><Link href="/explore">Explore</Link></nav><div className="top-actions"><Link className="account-link" href="/account">My account</Link></div></header><CommunityInviteAccept token={token}/></main>;
}