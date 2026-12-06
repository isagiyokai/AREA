"use client";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Comment = { id: string; author_id: string; content: string; created_at: string; username: string; display_name: string };
type Decision = { decision_id: string; options: string[]; closes_at: string | null; vote_counts: number[]; total_votes: number; my_vote: number | null };
const number = (value: number) => new Intl.NumberFormat("en-NG").format(Number(value || 0));

export default function ChronicleEntryActions({ entryId, entryType }: { entryId: string; entryType: string }) {
  const [comments,setComments] = useState<Comment[]>([]);
  const [decision,setDecision] = useState<Decision|null>(null);
  const [draft,setDraft] = useState("");
  const [userId,setUserId] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [expanded,setExpanded] = useState(false);
  const sb = useMemo(() => createClient(), []);

  const refresh = useCallback(async () => {
    const {data:{user}} = await sb.auth.getUser();
    setUserId(user?.id ?? null);
    const {data:rows,error:commentError} = await sb.from("area_chronicle_discussions")
      .select("id,author_id,content,created_at").eq("entry_id",entryId)
      .order("created_at",{ascending:true}).limit(80);
    if (commentError) { setError(commentError.message); return; }
    const raw = rows ?? [];
    const ids = Array.from(new Set(raw.map(row=>row.author_id)));
    const {data:profiles} = ids.length ? await sb.from("profiles").select("id,username,display_name").in("id",ids) : {data:[]};
    const byId = new Map((profiles??[]).map(profile=>[profile.id,profile]));
    setComments(raw.map(row=>({ ...row, username:byId.get(row.author_id)?.username ?? "citizen", display_name:byId.get(row.author_id)?.display_name ?? "AREA Citizen" })));
    if (entryType === "decision") {
      const {data:decisionRows,error:decisionError} = await sb.rpc("get_area_chronicle_decision",{p_entry_id:entryId});
      if (decisionError) setError(decisionError.message);
      else setDecision((decisionRows?.[0] as Decision|undefined) ?? null);
    }
  },[entryId,entryType,sb]);

  useEffect(()=>{ void refresh(); },[refresh]);

  async function addComment(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) { setError("Sign in to join the discussion."); return; }
    const content=draft.trim();
    if (!content || content.length>1000) return;
    setBusy(true);setError("");setNotice("");
    const {error:insertError}=await sb.from("area_chronicle_discussions").insert({entry_id:entryId,author_id:userId,content});
    if (insertError) setError(insertError.message);
    else {setDraft("");setNotice("Your contribution is part of the discussion.");await refresh();}
    setBusy(false);
  }

  async function vote(optionIndex:number) {
    if (!userId) { setError("Sign in to take part in this decision."); return; }
    if (!decision) return;
    setBusy(true);setError("");setNotice("");
    const {error:voteError}=await sb.rpc("cast_area_chronicle_vote",{p_decision_id:decision.decision_id,p_option_index:optionIndex});
    if (voteError) setError(voteError.message);
    else {setNotice("Your vote has been recorded. You can change it while voting remains open.");await refresh();}
    setBusy(false);
  }

  const closed=!!decision?.closes_at && new Date(decision.closes_at).getTime()<=Date.now();
  return <section className="chronicle-interactions">
    {entryType==="decision" && decision && <div className="chronicle-decision">
      <div className="chronicle-decision-head"><span>THE STREET DECIDES</span><span>{closed?"VOTING CLOSED":decision.closes_at?"CLOSES "+new Date(decision.closes_at).toLocaleDateString("en-NG"):"OPEN DECISION"}</span></div>
      {decision.options.map((option,index)=>{
        const count=Number(decision.vote_counts?.[index]??0);
        const percent=decision.total_votes?Math.round(count/decision.total_votes*100):0;
        return <button key={index} type="button" className={decision.my_vote===index?"chronicle-vote selected":"chronicle-vote"} onClick={()=>void vote(index)} disabled={busy||closed||!userId}>
          <span className="chronicle-vote-label"><strong>{option}</strong><small>{number(count)} · {percent}%</small></span>
          <span className="chronicle-vote-track"><i style={{width:percent+"%"}}/></span>
        </button>;
      })}
      <div className="chronicle-decision-foot"><span>{number(decision.total_votes)} votes</span><span>{decision.my_vote!==null?"Your vote is in":userId?"Choose an option":"Sign in to vote"}</span></div>
    </div>}
    <div className="chronicle-discussion">
      <button type="button" className="chronicle-discussion-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
        <span>OPEN DISCUSSION</span><strong>{comments.length} {comments.length===1?"contribution":"contributions"} {expanded?"−":"+"}</strong>
      </button>
      {expanded && <>
        {!comments.length?<p className="chronicle-discussion-empty">No one has added to this thread yet. A good question deserves a first voice.</p>:<div className="chronicle-comment-list">{comments.map(comment=><article className="chronicle-comment" key={comment.id}>
          <div><strong>{comment.display_name}</strong><span>@{comment.username} · {new Date(comment.created_at).toLocaleString("en-NG")}</span></div><p>{comment.content}</p>
        </article>)}</div>}
        <form className="chronicle-comment-form" onSubmit={addComment}>
          <textarea value={draft} onChange={event=>setDraft(event.target.value)} maxLength={1000} rows={2} placeholder={userId?"Add something worth considering…":"Sign in to contribute to this discussion."}/>
          <div><span>{draft.length}/1000</span><button className="btn primary" type="submit" disabled={busy||!draft.trim()||!userId}>{busy?"Sending…":"Add to the record"}</button></div>
        </form>
      </>}
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
  </section>;
}
