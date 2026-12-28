import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAreaBlockedUserIds } from "@/lib/area-blocks";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";

export const dynamic="force-dynamic";

type Citizen={id:string;username:string;display_name:string;area_class:string|null;bio:string|null};
type SearchPost={id:string;content:string;created_at:string;author_id:string;profiles:{id:string;username:string;display_name:string;area_class:string|null;bio:string|null}|{id:string;username:string;display_name:string;area_class:string|null;bio:string|null}[]|null};
type Trend={tag:string;usage_count:number};
type Recommendation={citizen_id:string;username:string;display_name:string;area_class:string|null;bio:string|null;mutual_connections:number;shared_communities:number;recent_activity:number;recommendation_reason:string};
const profileOf=(v:SearchPost["profiles"])=>Array.isArray(v)?v[0]??null:v;

export default async function ExplorePage({searchParams}:{searchParams:Promise<{q?:string;tag?:string}>}){
 const params=await searchParams;
 const rawTag=(params.tag??"").trim().toLowerCase().replace(/^#/,"");
 const tag=/^[a-z0-9_]{2,32}$/.test(rawTag)?rawTag:"";
 const query=(params.q??"").trim().slice(0,80);
 const hasSearch=!!tag||!!query;
 const supabase=await createClient();
 if(!supabase)throwAreaLoadError(new Error("Supabase client unavailable"),"Explore");
 let citizens:Citizen[]=[];let posts:SearchPost[]=[];let trends:Trend[]=[];let recommendations:Recommendation[]=[];
 let signedIn=false;let blockedUserIds:string[]=[];let blockReadFailed=false;
 if(supabase){
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError&&!isExpectedNoSessionError(authError))blockReadFailed=true;
  signedIn=!!user;
  if(user){const blockList=await getAreaBlockedUserIds(supabase,user.id);if(blockList.error)blockReadFailed=true;else blockedUserIds=blockList.blockedUserIds;}
  const [trendResult,recommendationResult]=await Promise.all([
   supabase.from("trending_tags").select("tag,usage_count").order("usage_count",{ascending:false}).limit(10),
   user&&!hasSearch&&!blockReadFailed?supabase.rpc("get_area_discovery_recommendations",{p_limit:12}):Promise.resolve({data:[],error:null})
  ]);
  throwAreaLoadError(trendResult.error,"trending topics");
  throwAreaLoadError(recommendationResult.error,"citizen recommendations");
  trends=(trendResult.data??[]) as Trend[];
  recommendations=(recommendationResult.data??[]) as Recommendation[];
  if(!blockReadFailed){
  if(tag){
   const {data:tagRows,error:tagError}=await supabase.from("area_tags").select("post_id,reply_id").eq("tag",tag).order("created_at",{ascending:false}).limit(60);
   throwAreaLoadError(tagError,"tagged conversations");
   const postIds=new Set<string>((tagRows??[]).flatMap(row=>row.post_id?[row.post_id]:[]));
   const replyIds=(tagRows??[]).flatMap(row=>row.reply_id?[row.reply_id]:[]);
   if(replyIds.length){
    const {data:replyRows,error:replyError}=await supabase.from("replies").select("post_id").in("id",replyIds);
    throwAreaLoadError(replyError,"tagged replies");
    for(const row of replyRows??[])postIds.add(row.post_id);
   }
   if(postIds.size){
    const {data:taggedPosts,error:taggedPostsError}=await supabase.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(id,username,display_name,area_class,bio)").in("id",[...postIds]).order("created_at",{ascending:false}).limit(40);
    throwAreaLoadError(taggedPostsError,"tagged posts");
    posts=((taggedPosts??[]) as SearchPost[]).filter(post=>!blockedUserIds.includes(post.author_id));
   }
  }else if(query){
   const pattern="%"+query+"%";
   const [byHandle,byName,postRows]=await Promise.all([
    supabase.from("profiles").select("id,username,display_name,area_class,bio").ilike("username",pattern).limit(12),
    supabase.from("profiles").select("id,username,display_name,area_class,bio").ilike("display_name",pattern).limit(12),
    supabase.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(id,username,display_name,area_class,bio)").ilike("content",pattern).is("community_id",null).order("created_at",{ascending:false}).limit(30)
   ]);
   throwAreaLoadError(byHandle.error,"citizen search");
   throwAreaLoadError(byName.error,"citizen search");
   throwAreaLoadError(postRows.error,"post search");
   const map=new Map<string,Citizen>();
   for(const citizen of [...(byHandle.data??[]),...(byName.data??[])])map.set(citizen.id,citizen as Citizen);
   citizens=[...map.values()].filter(citizen=>!blockedUserIds.includes(citizen.id)).slice(0,16);
   posts=((postRows.data??[]) as SearchPost[]).filter(post=>!blockedUserIds.includes(post.author_id));
  }else{
   const {data:recentRows,error:recentError}=await supabase.from("posts").select("id,content,created_at,author_id,profiles!posts_author_id_fkey(id,username,display_name,area_class,bio)").is("community_id",null).order("created_at",{ascending:false}).limit(30);
   throwAreaLoadError(recentError,"recent conversations");
   posts=((recentRows??[]) as SearchPost[]).filter(post=>!blockedUserIds.includes(post.author_id));
   const seen=new Set<string>();
   citizens=posts.flatMap(post=>{
    const profile=profileOf(post.profiles);
    if(!profile||seen.has(profile.id))return[];
    seen.add(profile.id);
    return[{...profile}];
   }).slice(0,12);
  }
  }
 }
 return <main className="shell explore-shell">
  <header className="top"><Link href="/" className="brand">AREA<span>.</span></Link><nav className="nav"><Link href="/">The street</Link><Link href="/gbas-gbos">Gbas Gbos</Link><Link className="nav-current" href="/explore">Explore</Link></nav><div className="top-actions"><Link className="account-link" href="/account">My account</Link></div></header>
  <section className="explore-intro"><span className="eyebrow">AREA / LOOK AROUND</span><h1>Find your people.<br/><em>Find the gist.</em></h1><p>Search what people are saying, meet active citizens and find conversations worth joining.</p></section>
  <form className="explore-search" action="/explore" method="get"><label htmlFor="area-search">SEARCH THE STREET</label><div><input id="area-search" name="q" type="search" maxLength={80} defaultValue={query} placeholder="Try a name, a handle or a topic…"/><button className="btn primary" type="submit">Search ↗</button></div></form>
  {blockReadFailed&&<p className="error" role="alert">We couldn't verify your session or block settings, so people and posts are hidden for now. <Link href={"/explore"+(query?"?q="+encodeURIComponent(query):tag?"?tag="+encodeURIComponent(tag):"")}>Refresh</Link></p>}
  {!hasSearch&&<section className="explore-section discovery-recommendations"><div className="explore-section-head"><div><span className="mini-label">CONNECTIONS / DISCOVERY</span><h2>People worth knowing</h2></div><span>{recommendations.length} suggestions</span></div>{!signedIn?<p className="notice">Sign in to see recommendations based on your connections and communities. <Link href="/login">Sign in ↗</Link></p>:blockReadFailed?<p className="notice">Discovery is paused until your block settings can be verified.</p>:!recommendations.length?<p className="notice">No strong matches yet. As the street grows and people connect, this space will surface relevant citizens—never invented profiles.</p>:<div className="explore-citizens">{recommendations.map(person=><article className="explore-citizen" key={person.citizen_id}><span className="explore-avatar">{person.display_name.slice(0,1).toUpperCase()}</span><span><strong>{person.display_name}</strong><small>@{person.username}{person.area_class?" · "+person.area_class.toUpperCase():""}</small>{person.bio&&<em>{person.bio}</em>}<small className="recommendation-reason">{person.recommendation_reason}</small></span><Link href={"/u/"+encodeURIComponent(person.username)} aria-label={"View "+person.display_name+"'s profile"}>View ↗</Link></article>)}</div>}</section>}
  {!!trends.length&&<section className="trending-strip"><div><span className="mini-label">MOVING THROUGH THE STREET</span><strong>Trending topics</strong></div><div className="trending-tags">{trends.map(item=><Link key={item.tag} href={"/explore?tag="+encodeURIComponent(item.tag)} className="trending-chip">#{item.tag}<small>{item.usage_count}</small></Link>)}</div></section>}
  <div className="explore-results">
   {!tag&&<section className="explore-section"><div className="explore-section-head"><div><span className="mini-label">{hasSearch?"CITIZENS":"RECENT VOICES"}</span><h2>{hasSearch?"People matching “"+query+"”":"People active on the street"}</h2></div><span>{citizens.length} {hasSearch?"found":"voices"}</span></div>{!citizens.length?<p className="notice">{blockReadFailed?"People are hidden until block settings can be verified.":hasSearch?"No citizens matched that search.":"No recent citizen activity yet."}</p>:<div className="explore-citizens">{citizens.map(c=><Link href={"/u/"+encodeURIComponent(c.username)} className="explore-citizen" key={c.id}><span className="explore-avatar">{c.display_name.slice(0,1).toUpperCase()}</span><span><strong>{c.display_name}</strong><small>@{c.username}{c.area_class?" · "+c.area_class.toUpperCase():""}</small>{c.bio&&<em>{c.bio}</em>}</span><b>↗</b></Link>)}</div>}</section>}
   <section className="explore-section"><div className="explore-section-head"><div><span className="mini-label">{tag?"HASHTAG / STREET ARCHIVE":hasSearch?"PUBLIC POSTS":"HAPPENING NOW"}</span><h2>{tag?"The gist under #"+tag:hasSearch?"The gist matching “"+query+"”":"Recent conversations"}</h2></div><span>{posts.length} found</span></div>{!posts.length?<p className="notice">{blockReadFailed?"Posts are hidden until block settings can be verified.":tag?"No posts or replies have used this tag yet.":hasSearch?"No posts matched that search. Try another word or phrase.":"The street is quiet for now. Start a conversation from the home feed."}</p>:<div className="explore-posts">{posts.map(post=>{const author=profileOf(post.profiles);return <article className="explore-post" key={post.id}><div className="explore-post-meta"><Link href={author?.username?"/u/"+encodeURIComponent(author.username):"/explore"}>{author?.display_name||"AREA Citizen"}</Link><span>@{author?.username||"citizen"} · {new Date(post.created_at).toLocaleDateString("en-NG",{day:"numeric",month:"short"})}</span></div><p>{post.content}</p><Link className="text-action" href={"/p/"+post.id}>Open conversation ↗</Link></article>;})}</div>}</section>
  </div>
  <footer className="site-footer"><span>AREA © 2026</span><span>A Nigerian digital society.</span><Link href="/">Back to the street ↗</Link></footer>
 </main>;
}
