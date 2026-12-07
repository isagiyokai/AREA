"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type TerritoryOption = { id: string; name: string };
type ClosedDecision = { decision_id: string; entry_id: string; title: string; options: string[]; closes_at: string };
type FollowupEntry = { id: string; title: string; entry_type: "outcome" | "clue" };

export default function ChronicleAdmin({ territories, closedDecisions, followupEntries }: { territories: TerritoryOption[]; closedDecisions: ClosedDecision[]; followupEntries: FollowupEntry[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [entryType, setEntryType] = useState<"chapter" | "clue" | "decision" | "outcome">("chapter");
  const [territoryId, setTerritoryId] = useState("");
  const [followsEntryId, setFollowsEntryId] = useState("");
  const [decisionOptions, setDecisionOptions] = useState(["",""]);
  const [decisionDuration, setDecisionDuration] = useState("7");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resolutionDecisionId, setResolutionDecisionId] = useState("");
  const [resolutionOptionIndex, setResolutionOptionIndex] = useState("0");
  const [resolutionText, setResolutionText] = useState("");
  const [resolutionBusy, setResolutionBusy] = useState(false);
  const [resolutionError, setResolutionError] = useState("");
  const [resolutionMessage, setResolutionMessage] = useState("");

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      if (entryType === "decision") {
        const options = decisionOptions.map(value => value.trim()).filter(Boolean);
        const closesAt = decisionDuration === "0" ? null : new Date(Date.now() + Number(decisionDuration) * 86400000).toISOString();
        const { error: publishError } = await supabase.rpc("admin_publish_area_chronicle_decision", {
          p_title: title.trim(), p_body: body.trim(), p_options: options,
          p_closes_at: closesAt, p_territory_id: territoryId || null,
        });
        if (publishError) throw publishError;
      } else if ((entryType === "chapter" || entryType === "clue") && followsEntryId) {
        const { error: publishError } = await supabase.rpc("admin_publish_area_chronicle_followup", {
          p_title: title.trim(), p_body: body.trim(), p_entry_type: entryType,
          p_territory_id: territoryId || null, p_follows_entry_id: followsEntryId,
        });
        if (publishError) throw publishError;
      } else {
        const { error: publishError } = await supabase.rpc("admin_publish_area_chronicle_entry", {
          p_title: title.trim(), p_body: body.trim(), p_entry_type: entryType, p_territory_id: territoryId || null,
        });
        if (publishError) throw publishError;
      }
      setTitle("");
      setBody("");
      setTerritoryId("");
      setFollowsEntryId("");
      setDecisionOptions(["",""]);
      setMessage("Chronicle entry published.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish this entry.");
    } finally {
      setBusy(false);
    }
  }

  async function recordOutcome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resolutionDecisionId) return;
    setResolutionBusy(true); setResolutionError(""); setResolutionMessage("");
    try {
      const supabase = createClient();
      const { error: recordError } = await supabase.rpc("admin_record_area_chronicle_outcome", {
        p_decision_id: resolutionDecisionId,
        p_selected_option_index: Number(resolutionOptionIndex),
        p_outcome_text: resolutionText.trim(),
      });
      if (recordError) throw recordError;
      setResolutionText(""); setResolutionDecisionId("");
      setResolutionMessage("The outcome has been added to the public Chronicle.");
      router.refresh();
    } catch (cause) {
      setResolutionError(cause instanceof Error ? cause.message : "Could not record this outcome.");
    } finally { setResolutionBusy(false); }
  }

  return (
    <section className="chronicle-admin">
      <span className="mini-label">LIVING WORLD / CHRONICLE DESK</span>
      <h2>Publish a piece of the record</h2>
      <p>Use this for a chapter, clue, citizen decision or recorded outcome. Publish only what is ready to become part of AREA's shared record.</p>
      <form onSubmit={publish}>
        <label>ENTRY TITLE<input value={title} onChange={event => setTitle(event.target.value)} minLength={4} maxLength={120} required placeholder="Give the entry a title" /></label>
        <label>ENTRY TYPE<select value={entryType} onChange={event => setEntryType(event.target.value as typeof entryType)}><option value="chapter">Chapter</option><option value="clue">Clue</option><option value="decision">Decision</option><option value="outcome">Outcome</option></select></label>
        {entryType === "decision" && <div className="chronicle-admin-options"><span className="mini-label">DECISION OPTIONS / 2–4</span>{decisionOptions.map((option,index)=><input key={index} value={option} maxLength={100} placeholder={"Option "+(index+1)} onChange={event=>setDecisionOptions(values=>values.map((value,i)=>i===index?event.target.value:value))} />)}<div className="chronicle-admin-option-tools">{decisionOptions.length<4&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>[...values,""])}>+ Add option</button>}{decisionOptions.length>2&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>values.slice(0,-1))}>Remove last</button>}<label>VOTING CLOSES<select value={decisionDuration} onChange={event=>setDecisionDuration(event.target.value)}><option value="1">In 24 hours</option><option value="3">In 3 days</option><option value="7">In 7 days</option><option value="14">In 14 days</option><option value="0">No closing date</option></select></label></div></div>}
        <label>THE RECORD<textarea value={body} onChange={event => setBody(event.target.value)} minLength={1} maxLength={5000} rows={5} required placeholder="Write what happened, what is uncertain, or what citizens need to decide." /></label>
        {entryType === "chapter" && followupEntries.length > 0 && <label>LINK TO PRIOR RECORD (OPTIONAL)<select value={followsEntryId} onChange={event => setFollowsEntryId(event.target.value)}><option value="">No linked record</option>{followupEntries.map(entry => <option key={entry.id} value={entry.id}>{entry.entry_type === "clue" ? "RESOLVE CLUE · " : "CONTINUE FROM OUTCOME · "}{entry.title}</option>)}</select></label>}
        <label>LINK TO TERRITORY (OPTIONAL)<select value={territoryId} onChange={event => setTerritoryId(event.target.value)}><option value="">No territory link</option>{territories.map(territory => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
        <button className="btn primary" type="submit" disabled={busy || title.trim().length < 4 || !body.trim() || (entryType === "decision" && (decisionOptions.filter(value=>value.trim()).length<2 || new Set(decisionOptions.filter(value=>value.trim()).map(value=>value.trim().toLowerCase())).size!==decisionOptions.filter(value=>value.trim()).length))}>{busy ? "Publishing…" : "Publish to Chronicle ↗"}</button>
      </form>
      {closedDecisions.length > 0 && <div className="chronicle-admin-options" style={{ marginTop: 28, paddingTop: 22, borderTop: "1px solid var(--line, rgba(255,255,255,.12))" }}>
        <span className="mini-label">CLOSED DECISIONS / RECORD THE CONSEQUENCE</span>
        <p>Choose a decision whose voting window has ended. The selected option must hold or share the highest vote count. If there is a tie, explain how the society is proceeding.</p>
        <form onSubmit={recordOutcome}>
          <label>DECISION TO RESOLVE<select value={resolutionDecisionId} onChange={event => { setResolutionDecisionId(event.target.value); setResolutionOptionIndex("0"); }} required>
            <option value="">Choose a closed decision</option>
            {closedDecisions.map(item => <option key={item.decision_id} value={item.decision_id}>{item.title}</option>)}
          </select></label>
          {resolutionDecisionId && <label>RESULT<select value={resolutionOptionIndex} onChange={event => setResolutionOptionIndex(event.target.value)}>
            {(closedDecisions.find(item => item.decision_id === resolutionDecisionId)?.options ?? []).map((option, index) => <option key={index} value={index}>{option}</option>)}
          </select></label>}
          <label>WHAT HAPPENED NEXT<textarea value={resolutionText} onChange={event => setResolutionText(event.target.value)} minLength={1} maxLength={3000} rows={4} required placeholder="Record what was carried out, what changed, or why the result led somewhere unexpected." /></label>
          <button className="btn primary" type="submit" disabled={resolutionBusy || !resolutionDecisionId || !resolutionText.trim()}>{resolutionBusy ? "Recording…" : "Publish recorded outcome ↗"}</button>
        </form>
        {resolutionError && <p className="error" role="alert">{resolutionError}</p>}
        {resolutionMessage && <p className="chronicle-admin-status" role="status">{resolutionMessage}</p>}
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="chronicle-admin-status" role="status">{message}</p>}
    </section>
  );
}
