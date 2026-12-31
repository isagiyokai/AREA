import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import AreaMarket from "@/components/area-market";
import { throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
export default async function MarketPage(){
 const supabase=await createClient();const {data:{user},error:authError}=supabase?await supabase.auth.getUser():{data:{user:null},error:null};throwAreaLoadError(authError,"your account session");
 return <main className="shell market-shell"><section className="market-masthead"><span className="eyebrow">AREA / THE MARKET</span><h1>Put your own<br/><em>stamp on it.</em></h1><p>Profile details, street marks and little things that make your corner yours.</p></section>
 <nav className="economy-switch" aria-label="AREA economy"><Link href="/wallet">AC wallet ↗</Link><span aria-current="page">AREA Market</span></nav>
 <div className="section-rule"><span>THE SHELVES</span><span>OWN IT · EQUIP IT · KEEP IT</span></div>
 <AreaMarket userId={user?.id??null}/>
 <footer className="site-footer"><span>AREA / MARKET</span><span>AC-only catalogue</span><Link href="/">Back to the street ↗</Link></footer></main>;
}