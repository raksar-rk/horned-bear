import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { InsufficientReport, Listing } from "../shared/types";
import { api, fmtDate, generate, type Step } from "./api";

const EXAMPLES = ["Infosys", "HDFC Bank", "Microsoft"];

export function SearchPanel({ onReport }: { onReport: (r: InsufficientReport | null) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<"" | "search" | "generate">("");
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [picked, setPicked] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const [steps, setSteps] = useState<{ docs: { title: string; url: string; docType: string; date?: string; status?: string }[]; phase: string } | null>(null);
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  async function find(term: string) {
    const t = term.trim();
    if (t.length < 2) { setError("Type at least two characters of a company name or ticker."); return; }
    setBusy("search"); setError(""); setListings(null); setPicked(null); setSteps(null); onReport(null);
    try {
      const r = await api.search(t);
      setListings(r.listings); setNotes(r.notes);
      if (r.listings.length === 1) setPicked(r.listings[0]);
      if (!r.listings.length) setError(`No listed company matched “${t}”. Try the full company name or the exchange ticker.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  async function run() {
    if (!picked) return;
    setBusy("generate"); setError(""); onReport(null);
    const docs: { title: string; url: string; docType: string; date?: string; status?: string }[] = [];
    const on = (s: Step) => {
      if (s.kind === "searching") setSteps({ docs: [], phase: "Searching the web for the latest official results documents…" });
      if (s.kind === "cached") setSteps({ docs: [], phase: "A debate for this listing and period already exists. Opening it…" });
      if (s.kind === "found") { docs.push(...s.docs); setSteps({ docs: [...docs], phase: `Found ${s.docs.length} official document${s.docs.length > 1 ? "s" : ""}. Reading…` }); }
      if (s.kind === "reading") { docs[s.index].status = "reading…"; setSteps({ docs: [...docs], phase: `Reading document ${s.index + 1} of ${docs.length}…` }); }
      if (s.kind === "read") { docs[s.index].status = s.detail; setSteps({ docs: [...docs], phase: `Reading…` }); }
      if (s.kind === "writing") setSteps({ docs: [...docs], phase: "Checking figures and writing both cases…" });
    };
    try {
      const r = await generate(picked, on);
      if (r.debateId) nav(`/d/${r.debateId}`);
      else if (r.report) { onReport(r.report); setSteps(null); }
    } catch (e) { setError((e as Error).message); setSteps(null); }
    finally { setBusy(""); }
  }

  return (
    <div className="search">
      <form onSubmit={(e) => { e.preventDefault(); find(q); }} role="search">
        <span className="prompt" aria-hidden="true">&gt;</span>
        <label htmlFor="q" className="sr-only">Company name or ticker</label>
        <input id="q" ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company name or ticker" autoComplete="off" />
        <button className="go" type="submit" disabled={busy !== ""}>{busy === "search" ? "Searching…" : "Find"}</button>
      </form>
      {!listings && (
        <p className="hint">
          Try{" "}
          {EXAMPLES.map((x, i) => (
            <span key={x}>{i > 0 && ", "}<button type="button" onClick={() => { setQ(x); find(x); }}>{x}</button></span>
          ))}
          . Indian and international listings are supported.
        </p>
      )}
      {listings && listings.length > 0 && (
        <div className="picker">
          <p id="pick-label">{listings.length > 1 ? `${listings.length} listings match. Choose the one you mean:` : "One listing matches:"}</p>
          <ul aria-labelledby="pick-label">
            {listings.map((l) => {
              const on = picked === l;
              return (
                <li key={`${l.exchange}-${l.symbol}-${l.name}`}>
                  <button type="button" aria-pressed={on} onClick={() => setPicked(l)}>
                    <span className="nm">{l.name}</span>
                    <span className="tk">{l.exchange}: {l.symbol}</span>
                    <span className="meta">{l.exchangeName}, {l.country}. Trades in {l.currency || "currency not stated"}.</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="cta-row">
            <button className="btn" type="button" onClick={run} disabled={!picked || busy !== ""}>
              {busy === "generate" ? "Generating…" : "Generate debate"}
            </button>
            {picked && <span style={{ fontSize: "0.9rem", color: "var(--muted)" }}>for {picked.name} on {picked.exchange}</span>}
          </div>
          {notes.length > 0 && <p style={{ paddingTop: 0 }}>{notes.join(" ")}</p>}
        </div>
      )}
      {steps && (
        <div className="progress" aria-live="polite">
          <p className="live" style={{ margin: "0 0 0.5rem" }}>{steps.phase}</p>
          {steps.docs.length > 0 && (
            <ol>
              {steps.docs.map((d) => (
                <li key={d.url} className={d.status && d.status !== "reading…" ? "done" : ""}>
                  {d.title}
                  <span className="doc">{d.docType}, {d.date ? `dated ${fmtDate(d.date)}` : "date to be read from document"}{d.status ? `: ${d.status}` : ""}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function Report({ r }: { r: InsufficientReport }) {
  return (
    <div className="report" role="status">
      <h2 className="h2" style={{ fontSize: "var(--s2)" }}>Not enough evidence for a fair debate on {r.company.name}</h2>
      <p className="intro" style={{ marginBottom: "1.25rem" }}>
        A debate needs a margin figure the company reports every period, a comparison point, and at least two disclosed points for each side. Here is what the search turned up on {fmtDate(r.checkedAt)}.
      </p>
      <div className="cols">
        <div>
          <h3>Found</h3>
          {r.found.length ? <ul>{r.found.map((f, i) => <li key={i}>{f}</li>)}</ul> : <p>Nothing usable.</p>}
        </div>
        <div>
          <h3>Missing</h3>
          <ul>{r.missing.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
      </div>
      {r.sources.length > 0 && (
        <>
          <h3>Documents checked</h3>
          <ul className="sources">
            {r.sources.map((s) => (
              <li key={s.url}>
                <span className="sid">{s.id}</span>
                <span>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                  <span className="sm">{s.publisher}. {s.official ? "Official source" : "Not an official company, exchange or regulator source, so not used as evidence"}. {s.publishedDate ? `Dated ${fmtDate(s.publishedDate)}` : "No date found"}.</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
