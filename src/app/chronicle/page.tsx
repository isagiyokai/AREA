import Link from "next/link";
import ChronicleEntryActions from "@/components/chronicle-entry-actions";
import { createClient } from "@/lib/supabase/server";
import { throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic = "force-dynamic";

type PulseRow = {
  territory_id: string;
  territory_name: string;
  description: string;
  owner_username: string;
  active_citizens: number;
  arrivals_last_7d: number;
};
type ChronicleOutcome = {
  selected_option_index: number;
  vote_counts: number[];
  total_votes: number;
  decision: { options: string[] } | { options: string[] }[] | null;
};
type ChronicleRow = {
  id: string;
  title: string;
  body: string;
  entry_type: "chapter" | "clue" | "decision" | "outcome" | "event";
  event_id: string | null;
  challenge_id: string | null;
  challenge: { post_id: string } | { post_id: string }[] | null;
  published_at: string | null;
  territory: { name: string } | { name: string }[] | null;
  outcome?: ChronicleOutcome | null;
  follows_entry_id: string | null;
  follows?: { id: string; title: string; entry_type: "chapter" | "clue" | "decision" | "outcome" | "event" } | { id: string; title: string; entry_type: "chapter" | "clue" | "decision" | "outcome" | "event" }[] | null;
};

const typeLabel: Record<ChronicleRow["entry_type"], string> = {
  chapter: "Chronicle",
  clue: "A loose thread",
  decision: "Citizen decision",
  outcome: "Recorded outcome",
  event: "A gathering",
};
const number = (value: number) => new Intl.NumberFormat("en-NG").format(Number(value || 0));

export default async function ChroniclePage() {
  const supabase = await createClient();
  if(!supabase)throwAreaLoadError(new Error("Supabase client unavailable"),"the Chronicle");
  let pulse: PulseRow[] = [];
  let entries: ChronicleRow[] = [];
  let resolvedClueIds = new Set<string>();
  if (supabase) {
    const [pulseResult, entryResult] = await Promise.all([
      supabase.rpc("get_area_territory_pulse"),
      supabase.from("area_chronicle_entries")
        .select("id,title,body,entry_type,published_at,event_id,challenge_id,challenge:argument_challenges!area_chronicle_entries_challenge_id_fkey(post_id),follows_entry_id,territory:agbero_territories(name),follows:area_chronicle_entries!follows_entry_id(id,title,entry_type)")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(40),
    ]);
    throwAreaLoadError(pulseResult.error,"the territory pulse");
    throwAreaLoadError(entryResult.error,"Chronicle entries");
    pulse = (pulseResult.data ?? []) as PulseRow[];
    entries = (entryResult.data ?? []) as unknown as ChronicleRow[];
    const { data: resolvedRows,error:resolvedError } = await supabase.from("area_chronicle_entries").select("follows_entry_id").eq("status", "published").eq("entry_type", "chapter").not("follows_entry_id", "is", null);
    throwAreaLoadError(resolvedError,"resolved Chronicle clues");
    resolvedClueIds = new Set((resolvedRows ?? []).map(row => row.follows_entry_id as string));
    const outcomeEntryIds = entries.filter(entry => entry.entry_type === "outcome").map(entry => entry.id);
    if (outcomeEntryIds.length) {
      const { data: outcomeRows,error:outcomeError } = await supabase.from("area_chronicle_decision_outcomes")
        .select("outcome_entry_id,selected_option_index,vote_counts,total_votes,decision:area_chronicle_decisions(options)")
        .in("outcome_entry_id", outcomeEntryIds);
      throwAreaLoadError(outcomeError,"Chronicle decision outcomes");
      const outcomes = new Map((outcomeRows ?? []).map(row => [row.outcome_entry_id, {
        selected_option_index: row.selected_option_index,
        vote_counts: row.vote_counts,
        total_votes: row.total_votes,
        decision: row.decision,
      }]));
      entries = entries.map(entry => ({ ...entry, outcome: outcomes.get(entry.id) ?? null }));
    }
  }
  const activeCitizens = pulse.reduce((sum, item) => sum + Number(item.active_citizens || 0), 0);
  const arrivals = pulse.reduce((sum, item) => sum + Number(item.arrivals_last_7d || 0), 0);

  return (
    <main className="shell chronicle-shell">
      <section className="chronicle-masthead">
        <span className="eyebrow">AREA / THE LIVING WORLD</span>
        <h1>The street has a memory.<br /><em>What happens next is unwritten.</em></h1>
        <p>The Chronicle records the things that shape this society. The Territory Pulse shows the ground as it actually stands. Some stories are familiar. Some details do not quite add up. Citizens decide what matters.</p>
      </section>
      <div className="section-rule"><span>THE RECORD & THE GROUND</span><span>BUILT FROM REAL PARTICIPATION</span></div>
      <div className="chronicle-layout">
        <section className="chronicle-feed">
          <div className="chronicle-section-head"><div><span className="mini-label">THE LIVING CHRONICLE</span><h2>What the street remembers</h2></div><span>{entries.length} entries</span></div>
          {!entries.length ? (
            <div className="chronicle-empty">
              <strong>The record is still open.</strong>
              <p>There are no published chapters yet. AREA will not invent a past or pretend citizens have done things they have not. The first entry will begin the shared record.</p>
            </div>
          ) : entries.map(entry => {
            const territory = Array.isArray(entry.territory) ? entry.territory[0] ?? null : entry.territory;
            return (
              <article className="chronicle-entry" id={"chronicle-"+entry.id} key={entry.id}>
                <div className="chronicle-entry-top"><span className="chronicle-entry-type">{entry.challenge_id ? "Gbas Gbos outcome" : typeLabel[entry.entry_type]}</span><time>{entry.published_at ? new Date(entry.published_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "Recently published"}</time></div>
                <h3>{entry.title}</h3>
                <p>{entry.body}</p>
                {entry.entry_type === "event" && entry.event_id && <Link className="chronicle-entry-territory" href={"/events#event-"+entry.event_id}>OPEN THE GATHERING ↗</Link>}
                {entry.challenge_id && (() => { const source = Array.isArray(entry.challenge) ? entry.challenge[0] : entry.challenge; return source?.post_id ? <Link className="chronicle-entry-territory" href={"/p/"+source.post_id}>OPEN THE ORIGINAL EXCHANGE ↗</Link> : null; })()}
                {entry.entry_type === "clue" && <span className="chronicle-entry-territory">{resolvedClueIds.has(entry.id) ? "CLUE STATUS / RESOLVED" : "CLUE STATUS / UNRESOLVED"}</span>}
                {entry.entry_type === "outcome" && entry.outcome && (() => {
                  const decision = Array.isArray(entry.outcome.decision) ? entry.outcome.decision[0] : entry.outcome.decision;
                  const selected = decision?.options?.[entry.outcome.selected_option_index] ?? "Recorded choice";
                  return <div className="chronicle-outcome-result">
                    <span className="mini-label">CITIZEN DECISION / FINAL TALLY</span>
                    <strong>{selected}</strong>
                    <span>{number(entry.outcome.total_votes)} votes recorded</span>
                    <div>{(decision?.options ?? []).map((option, index) => <span key={index}>{option} · {number(entry.outcome?.vote_counts?.[index] ?? 0)}</span>)}</div>
                  </div>;
                })()}
                {entry.follows && (() => { const previous = Array.isArray(entry.follows) ? entry.follows[0] : entry.follows; return previous ? <Link className="chronicle-entry-territory" href={"#chronicle-"+previous.id}>{previous.entry_type === "clue" ? "RESOLVES CLUE / " : "CONTINUES FROM / "}{previous.title}</Link> : null; })()}
                {territory && <span className="chronicle-entry-territory">TIED TO / {territory.name}</span>}
                <ChronicleEntryActions entryId={entry.id} entryType={entry.entry_type}/>
              </article>
            );
          })}
        </section>
        <aside className="territory-pulse">
          <div className="chronicle-section-head"><div><span className="mini-label">TERRITORY PULSE</span><h2>Where things stand</h2></div><span>LIVE COUNTS</span></div>
          <div className="pulse-summary">
            <div className="pulse-stat"><strong>{pulse.length}</strong><span>Active territories</span></div>
            <div className="pulse-stat"><strong>{number(activeCitizens)}</strong><span>Citizens inside</span></div>
            <div className="pulse-stat"><strong>{number(arrivals)}</strong><span>Entries · 7 days</span></div>
          </div>
          {!pulse.length ? <p className="notice">No active territories have been established yet.</p> : pulse.map(item => (
            <article className="pulse-territory" key={item.territory_id}>
              <h3>{item.territory_name}</h3>
              <p>{item.description || "An active territory in the AREA society."}</p>
              <div className="pulse-territory-foot"><span>{number(item.active_citizens)} inside</span><span>{number(item.arrivals_last_7d)} new entries · 7d</span><span>Owner @{item.owner_username}</span></div>
            </article>
          ))}
          <p className="pulse-note">This is a snapshot, not a popularity contest. Counts come from active territory memberships; AC cannot buy influence here.</p>
          <Link className="text-action" href="/territories">Visit the territories ↗</Link>
        </aside>
      </div>
      <footer className="site-footer"><span>AREA / THE LIVING WORLD</span><span>Curiosity. Connection. Consequence.</span><Link href="/">Back to the street ↗</Link></footer>
    </main>
  );
}
