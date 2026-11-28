import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";

type Standing={user_id:string;username:string;display_name:string;area_class:string|null;standing_points:number;standing_title:string;standing_rank:number;posts:number;replies:number;replies_received:number;followers:number;yard_points:number;yard_title:string;yard_rank:number;callouts_started:number;callouts_received:number;yard_replies:number};
type Promotion={id:number;user_id:string;username:string;display_name:string;area_class:string;previous_grade:string;new_grade:string;promoted_at:string};

export default async function LeaderboardPage(){
 const supabase=await createClient();
 const [{data},{data:promotionRows}]=supabase?await Promise.all([
  supabase.from("citizen_standing").select("user_id,username,display_name,area_class,standing_points,standing_title,standing_rank,posts,replies,replies_received,followers,yard_points,yard_title,yard_rank,callouts_started,callouts_received,yard_replies").order("standing_points",{ascending:false}).order("created_at",{ascending:true}).limit(100),
  supabase.from("area_recent_promotions").select("id,user_id,username,display_name,area_class,previous_grade,new_grade,promoted_at").order("promoted_at",{ascending:false}).limit(8)
 ]):[{data:[]},{data:[]}];
 const rows=(data??[]) as Standing[];
 const promotions=(promotionRows??[]) as Promotion[];
 const citizenIds=rows.map(r=>r.user_id);
 const {data:gradeRows}=supabase&&citizenIds.length?await supabase.from("profiles").select("id,area_grade").in("id",citizenIds):{data:[] as {id:string;area_grade:string|null}[]};
 const grades=new Map((gradeRows??[]).map(row=>[row.id,row.area_grade]));
 return <main className="shell">
  <header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><nav className="nav"><Link href="/">The street</Link><Link href="/gbas-gbos">Gbas Gbos</Link><Link href="/explore">Explore</Link><Link className="nav-current" href="/leaderboard">Leaderboard</Link></nav><div className="top-actions"><Link className="account-link" href="/account">My account</Link></div></header>
  <section className="leaderboard-intro"><span className="mini-label">AREA / STREET STANDING</span><h1>Names carry <em>weight.</em></h1><p>Street standing counts posts, replies, replies received and followers. Gbas Gbos standing counts callouts started or received and replies inside the yard. Neither score rewards insults, outrage or payment.</p></section>
  {promotions.length>0&&<section className="promotion-feed"><div className="promotion-feed-head"><div><span className="mini-label">RECENT MOVES / THE STREET REMEMBERS</span><h2>Names moving up.</h2></div><span>{promotions.length} LATEST PROMOTIONS</span></div><div className="promotion-feed-list">{promotions.map(item=><Link className="promotion-feed-item" href={"/u/"+encodeURIComponent(item.username)} key={item.id}><span className="promotion-feed-mark">↑</span><span><strong>{item.display_name}</strong><small>@{item.username} · {item.area_class.toUpperCase()}</small></span><span className="promotion-feed-change"><small>{item.previous_grade}</small><b>{item.new_grade}</b></span><time>{new Date(item.promoted_at).toLocaleDateString("en-NG",{day:"numeric",month:"short"})}</time></Link>)}</div></section>}
  <section className="leaderboard-wrap"><div className="leaderboard-head"><span>THE STREET / TOP 100</span><span>{rows.length} CITIZENS WITH A PLACE</span></div>
   {!rows.length?<div className="dm-empty"><strong>The board is waiting.</strong><p>As citizens post, reply and build connections, their standing will appear here.</p></div>:rows.map((r,i)=><Link className="leaderboard-row" href={"/u/"+encodeURIComponent(r.username)} key={r.user_id}><span className="leaderboard-rank">#{i+1}</span><span className="leaderboard-citizen"><strong>{r.display_name}</strong><small>@{r.username} · {r.area_class?r.area_class.toUpperCase()+" / ":""}{grades.get(r.user_id)||"Unranked"} · {r.standing_title.toUpperCase()}</small></span><span className="leaderboard-score"><strong>{r.standing_points}</strong><small>STREET PTS</small><strong>{r.yard_points}</strong><small>YARD PTS · #{r.yard_rank}</small></span></Link>)}
  </section>
  <footer className="site-footer"><span>AREA © 2026</span><span>Participation is not a popularity contest.</span><Link href="/">Back to the street ↗</Link></footer>
 </main>;
}
