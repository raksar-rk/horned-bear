import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Listing } from "../../shared/types";
import { api, generate } from "../api";

type Line = { ok: boolean | null; text: string };
type Scenario = { key: string; title: string; query: string; pick: (ls: Listing[]) => Listing | undefined; expect: string };

const SCENARIOS: Scenario[] = [
  { key: "in", title: "Indian stock, not in the featured archive", query: "Reliance Industries", pick: (ls) => ls.find((l) => l.exchange === "NSE") ?? ls[0], expect: "debate" },
  { key: "us", title: "Overseas stock, not in the featured archive", query: "Microsoft", pick: (ls) => ls.find((l) => ["NASDAQ", "NYSE", "US"].includes(l.exchange)) ?? ls[0], expect: "debate" },
  { key: "amb", title: "Ambiguous ticker", query: "INFY", pick: () => undefined, expect: "several listings" },
  { key: "thin", title: "Company with little published data", query: "Kaushalya", pick: (ls) => ls[0], expect: "insufficient report" },
];

export default function Status() {
  const [health, setHealth] = useState<Awaited<ReturnType<typeof api.health>> | null>(null);
  const [err, setErr] = useState("");
  const [queries, setQueries] = useState(Object.fromEntries(SCENARIOS.map((s) => [s.key, s.query])) as Record<string, string>);
  const [log, setLog] = useState<Record<string, Line[]>>({});
  const [running, setRunning] = useState("");
  useEffect(() => { api.health().then(setHealth).catch((e) => setErr((e as Error).message)); }, []);

  const push = (k: string, l: Line) => setLog((x) => ({ ...x, [k]: [...(x[k] ?? []), l] }));

  async function verifyDebate(k: string, id: string) {
    const page = await fetch(`/d/${id}`);
    const html = await page.text();
    push(k, { ok: page.ok && html.includes('id="root"'), text: `Shared link /d/${id} after a refresh: HTTP ${page.status}` });
    const v = await api.debate(id);
    push(k, { ok: true, text: `Debate loads: ${v.debate.question}` });
    const lc = await api.linkcheck(id);
    for (const r of lc.results) push(k, { ok: r.ok, text: `Source link ${r.ok ? "opens" : "failed"} (HTTP ${r.status || r.error}): ${r.url}` });
    const again = await api.start(v.debate.company);
    push(k, { ok: again.kind === "cached" && again.debateId === id, text: `Repeat search uses the saved debate: ${again.kind}${again.debateId ? ` (${again.debateId})` : ""}` });
  }

  async function run(s: Scenario) {
    setRunning(s.key); setLog((x) => ({ ...x, [s.key]: [] }));
    try {
      const r = await api.search(queries[s.key]);
      push(s.key, { ok: r.listings.length > 0, text: `Lookup “${queries[s.key]}”: ${r.listings.length} listing(s): ${r.listings.map((l) => `${l.exchange}:${l.symbol} (${l.currency})`).join(", ")}` });
      if (s.key === "amb") {
        const exch = new Set(r.listings.map((l) => l.exchange));
        push(s.key, { ok: exch.size >= 2, text: `Visitor is asked to choose between ${exch.size} exchanges.` });
        return;
      }
      const l = s.pick(r.listings);
      if (!l) { push(s.key, { ok: false, text: "No listing to pick." }); return; }
      const res = await generate(l, (st) => {
        if (st.kind === "found") push(s.key, { ok: true, text: `Found ${st.docs.length} official document(s): ${st.docs.map((d) => d.title).join("; ")}` });
        if (st.kind === "read") push(s.key, { ok: st.ok, text: `Document ${st.index + 1}: ${st.detail}` });
        if (st.kind === "cached") push(s.key, { ok: true, text: "Saved debate reused." });
      });
      if (res.debateId) { push(s.key, { ok: s.expect === "debate" ? true : null, text: `Debate created: /d/${res.debateId}` }); await verifyDebate(s.key, res.debateId); }
      if (res.report) push(s.key, { ok: s.expect === "insufficient report" ? true : null, text: `Insufficient-evidence report. Missing: ${res.report.missing.join(" ")}` });
    } catch (e) { push(s.key, { ok: false, text: (e as Error).message }); }
    finally { setRunning(""); }
  }

  const flag = (b: boolean | string | undefined) => (b ? <span className="ok">Set</span> : <span className="bad">Not set</span>);

  return (
    <main id="main" className="wrap" style={{ paddingTop: "2.5rem" }}>
      <h1 className="h2" style={{ fontSize: "var(--s4)" }}>Status and self-test</h1>
      <p className="intro">Checks the keys on the server and runs the four acceptance scenarios against the live site, using the same steps a visitor's browser does. Each scenario uses about three web-search credits.</p>
      {err && <p className="error">{err}</p>}
      {health && (
        <table className="t" style={{ maxWidth: 640, marginBottom: "2rem" }}>
          <tbody>
            <tr><th>Alpha Vantage (listing search)</th><td>{flag(health.alphaVantage)}</td></tr>
            <tr><th>Tavily (filing and news search)</th><td>{flag(health.tavily)}</td></tr>
            <tr><th>EODHD (daily US prices)</th><td>{flag(health.eodhd)}</td></tr>
            <tr><th>Marketstack (backup prices)</th><td>{flag(health.marketstack)}</td></tr>
            <tr><th>SEC EDGAR contact (US filings)</th><td>{flag(health.sec)}</td></tr>
            <tr><th>AI wording (optional)</th><td>{health.ai ? <span className="ok">{health.ai}</span> : "Off: rule-based debates"}</td></tr>
            <tr><th>Re-search a company after</th><td>{health.refreshDays} days</td></tr>
          </tbody>
        </table>
      )}
      {SCENARIOS.map((s) => (
        <div key={s.key} className="panel" style={{ marginBottom: "1rem" }}>
          <h2 style={{ fontSize: "var(--s1)" }}>{s.title}</h2>
          <p style={{ marginBottom: "0.6rem" }}>Expected: {s.expect}.</p>
          <div className="share" style={{ marginTop: 0 }}>
            <label className="sr-only" htmlFor={`q-${s.key}`}>Query</label>
            <input id={`q-${s.key}`} value={queries[s.key]} onChange={(e) => setQueries({ ...queries, [s.key]: e.target.value })} />
            <button className="btn" onClick={() => run(s)} disabled={!!running}>{running === s.key ? "Running…" : "Run"}</button>
          </div>
          {(log[s.key] ?? []).length > 0 && (
            <ul style={{ margin: "1rem 0 0", paddingLeft: "1.2rem", fontSize: "0.92rem" }}>
              {log[s.key].map((l, i) => <li key={i} className={l.ok === false ? "bad" : ""}>{l.ok === true ? "Pass: " : l.ok === false ? "Fail: " : ""}{l.text}</li>)}
            </ul>
          )}
        </div>
      ))}
      <p><Link to="/">Back to search</Link></p>
    </main>
  );
}
