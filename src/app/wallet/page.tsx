import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AcWalletPanel from "@/components/ac-wallet-panel";
import { throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic="force-dynamic";
export default async function WalletPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user},error:authError}=await supabase.auth.getUser();throwAreaLoadError(authError,"your account session");if(!user)redirect("/login");
 const {data,error}=await supabase.rpc("get_my_ac_wallet");throwAreaLoadError(error,"your AC wallet");
 const paymentsEnabled=(process.env.AREA_PAYMENTS_ENABLED === "true" && Boolean(process.env.PAYSTACK_SECRET_KEY&&process.env.PAYSTACK_WEBHOOK_SECRET&&process.env.SUPABASE_SERVICE_ROLE_KEY&&process.env.NEXT_PUBLIC_SITE_URL));
 return <main className="shell wallet-shell">
  <section className="wallet-masthead"><span className="eyebrow">AREA / THE INTERNAL ECONOMY</span><h1>Money makes<br/>the <em>street move.</em></h1><p>Your AC, your transfers and every movement recorded. No invisible deductions.</p></section>
  <nav className="economy-switch" aria-label="AREA economy"><span aria-current="page">AC wallet</span><Link href="/market">AREA Market ↗</Link></nav>
  <div className="section-rule"><span>THE WALLET</span><span>EVERY MOVE HAS A RECORD</span></div>
  <AcWalletPanel initialWallet={data as {balance_ac:number;history:never[]}|null} paymentsEnabled={paymentsEnabled}/>
  <footer className="site-footer"><span>AREA / AC ECONOMY</span><span>Internal currency ledger</span><Link href="/">Back to the street ↗</Link></footer>
 </main>;
}
