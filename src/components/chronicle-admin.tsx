"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type TerritoryOption = { id: string; name: string };

export default function ChronicleAdmin({ territories }: { territories: TerritoryOption[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [entryType, setEntryType] = useState<"chapter" | "clue" | "decision" | "outcome">("chapter");
  const [territoryId, setTerritoryId] = useState("");
  const [decisionOptions, setDecisionOptions] = useState(["",""]);
  const [decisionDuration, setDecisionDuration] = useState("7");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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
      } else {
        const { error: publishError } = await supabase.rpc("admin_publish_area_chronicle_entry", {
          p_title: title.trim(), p_body: body.trim(), p_entry_type: entryType, p_territory_id: territoryId || null,
        });
        if (publishError) throw publishError;
      }
      setTitle("");
      setBody("");
      setTerritoryId("");
      setDecisionOptions(["",""]);
      setMessage("Chronicle entry published.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish this entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chronicle-admin">
      <span className="mini-label">LIVING WORLD / CHRONICLE DESK</span>
      <h2>Publish a piece of the record</h2>
      <p>Use this for a chapter, clue, citizen decision or recorded outcome. Publish only what is ready to become part of AREA's shared record.</p>
      <form onSubmit={publish}>
        <label>ENTRY TITLE<input value={title} onChange={event => setTitle(event.target.value)} minLength={4} maxLength={120} required placeholder="Give the entry a title" /></label>
        <label>ENTRY TYPE<select value={entryType} onChange={event => setEntryType(event.target.value as typeof entryType)}><option value="chapter">Chapter</option><option value="clue">Clue</option><option value="decision">Decision</option><option value="outcome">Outcome</option></select></label>
        {entryType === "decision" && <div className="chronicle-admin-options"><span className="mini-label">DECISION OPTIONS / 2–4</span>{decisionOptions.map((option,index)=><input key={index} value={option} maxLength={100} placeholder={"Option "+(index+1)} onChange={event=>setDecisionOptions(values=>values.map((value,i)=>i===index?event.target.value:value))}/ >)}<div className="chronicle-admin-option-tools">{decisionOptions.length<4&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>[...values,""])}>+ Add option</button>}{decisionOptions.length>2&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>values.slice(0,-1))}>Remove last</button>}<label>VOTING CLOSES<select value={decisionDuration} onChange={event=>setDecisionDuration(event.target.value)}><option value="1">In 24 hours</option><option value="3">In 3 days</option><option value="7">In 7 days</option><option value="14">In 14 days</option><option value="0">No closing date</option></select></label></div></div>}
        {entryType === "decision" && <div className="chronicle-admin-options"><span className="mini-label">DECISION OPTIONS / 2–4</span>{decisionOptions.map((option,index)=><input key={index} value={option} maxLength={100} placeholder={"Option "+(index+1)} onChange={event=>setDecisionOptions(values=>values.map((value,i)=>i===index?event.target.value:value))} />)}<div className="chronicle-admin-option-tools">{decisionOptions.length<4&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>[...values,""])}>+ Add option</button>}{decisionOptions.length>2&&<button type="button" className="text-action" onClick={()=>setDecisionOptions(values=>values.slice(0,-1))}>Remove last</button>}<label>VOTING CLOSES<select value={decisionDuration} onChange={event=>setDecisionDuration(event.target.value)}><option value="1">In 24 hours</option><option value="3">In 3 days</option><option value="7">In 7 days</option><option value="14">In 14 days</option><option value="0">No closing date</option></select></label></div></div>}
        <label>THE RECORD<textarea value={body} onChange={event => setBody(event.target.value)} minLength={1} maxLength={5000} rows={5} required placeholder="Write what happened, what is uncertain, or what citizens need to decide." /></label>
        <label>LINK TO TERRITORY (OPTIONAL)<select value={territoryId} onChange={event => setTerritoryId(event.target.value)}><option value="">No territory link</option>{territories.map(territory => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
        <button className="btn primary" type="submit" disabled={busy || title.trim().length < 4 || !body.trim() || (entryType === "decision" && (decisionOptions.filter(value=>value.trim()).length<2 || new Set(decisionOptions.filter(value=>value.trim()).map(value=>value.trim().toLowerCase())).size!==decisionOptions.filter(value=>value.trim()).length))}>{busy ? "Publishing…" : "Publish to Chronicle ↗"}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="chronicle-admin-status" role="status">{message}</p>}
    </section>
  );
}
