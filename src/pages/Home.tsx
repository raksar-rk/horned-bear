import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ArchiveEntry, DebateView, InsufficientReport } from "../../shared/types";
import { FEATURED_DEBATES } from "../../shared/featured";
import { api, fmtDate } from "../api";
import { Fork, Stamp } from "../components";
import { Report, SearchPanel } from "../SearchPanel";
import { StatusPill } from "./Archive";
import { fmtPrice, useReveal } from "../terminal";

type TapeRow = { id: string; last: number | null; change1w: number | null; currency: string };

/** Recent debates as a terminal-style data grid with the last weekly close beside each. */
function Board({ items }: { items: ArchiveEntry[] }) {
  const [px, setPx] = useState<Record<string, TapeRow>>({});
  const nav = useNavigate();
  useEffect(() => { fetch("/api/tape").then((r) => r.json()).then((rows: (TapeRow & { exchange: string; symbol: string })[]) => setPx(Object.fromEntries(rows.map((r) => [`${r.exchange}:${r.symbol}`, r])))).catch(() => undefined); }, []);
  if (!items.length) return <p className="intro">No debates yet. Search for a company above to create the first one.</p>;
  return (
    <div className="tpanel">
      <header><span><span className="dot" aria-hidden="true" /><b>Debate board</b></span><span>prices: last weekly close</span></header>
      <table className="tbl">
        <thead><tr><th>Ticker</th><th className="hide-s" style={{ textAlign: "right" }}>Last</th><th className="hide-s" style={{ textAlign: "right" }}>1W</th><th>Question</th><th>Status</th></tr></thead>
        <tbody>
          {items.map((e) => {
            const p = px[`${e.exchange}:${e.symbol}`];
            return (
              <tr key={e.id} onClick={() => nav(`/d/${e.id}`)}>
                <td className="tk"><Link to={`/d/${e.id}`} onClick={(ev) => ev.stopPropagation()}>{e.exchange}:{e.symbol}</Link><br /><small style={{ color: "var(--muted)" }}>{e.periodLabel} to {e.nextLabel}</small></td>
                <td className="num hide-s">{p?.last != null ? fmtPrice(p.last, p.currency) : "–"}</td>
                <td className={`num hide-s ${p?.change1w == null ? "" : p.change1w >= 0 ? "ok" : "bad"}`}>{p?.change1w != null ? `${p.change1w >= 0 ? "+" : ""}${p.change1w.toFixed(2)}%` : "–"}</td>
                <td className="q">{e.question}</td>
                <td><StatusPill e={e} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const FEATURED = FEATURED_DEBATES.filter((d) => d.featured);
const shortCo = (n: string) => n.replace(/\s*(Limited|Ltd\.?|plc|Inc\.?)$/i, "").replace("Tata Consultancy Services", "TCS");

/** Featured debates as a title row that swaps the detail view (after Thibaut Crépelle's works switcher). */
function FeaturedSwitcher() {
  const [i, setI] = useState(0);
  const [views, setViews] = useState<Record<string, DebateView>>({});
  useEffect(() => {
    FEATURED.forEach((d) => api.debate(d.id).then((v) => setViews((x) => ({ ...x, [d.id]: v }))).catch(() => undefined));
  }, []);
  const d = FEATURED[i];
  const v = views[d.id];
  const settled = v?.status === "settled";
  return (
    <section className="block">
      <div className="wrap">
        <h2 className="h2">Featured debates</h2>
        <p className="intro">Written by hand from each company's own results documents, as a reference for what the generator aims for. Pick a company.</p>
        <div className="switch" role="tablist" aria-label="Featured companies">
          {FEATURED.map((f, k) => (
            <button key={f.id} role="tab" id={`ft-${k}`} aria-selected={k === i} aria-controls="featured-panel" onClick={() => setI(k)}>
              {shortCo(f.company.name)}<small>{f.company.exchange}: {f.company.symbol}</small>
            </button>
          ))}
        </div>
        <div className="featured" id="featured-panel" role="tabpanel" aria-labelledby={`ft-${i}`}>
          <div className="stamp-wrap">
            {settled
              ? <Stamp ring="RESULT IN" center={d.nextPeriod.label} label="Result in" />
              : <Stamp ring="AWAITING RESULTS" center={d.nextPeriod.label} spin label={`Awaiting ${d.nextPeriod.label} results`} />}
          </div>
          <div>
            <p className="co">{d.company.exchange}: {d.company.symbol}, {d.reportingPeriod.label}. Documents published {fmtDate(d.infoCutoff)}.</p>
            <p className="q"><mark className="q-mark">{d.question}</mark></p>
            <p style={{ margin: "0 0 1.25rem", fontFamily: "var(--serif)", color: "var(--ink-2)" }}>
              <strong style={{ color: "var(--pine)" }}>Bull:</strong> {d.bull.prediction}<br />
              <strong style={{ color: "var(--garnet)" }}>Bear:</strong> {d.bear.prediction}
            </p>
            <div className="vote-row" style={{ marginBottom: 0 }}>
              <Link className="btn" to={`/d/${d.id}`}>Read both cases</Link>
              <button className="btn ghost" onClick={() => setI((i + 1) % FEATURED.length)}>Next: {shortCo(FEATURED[(i + 1) % FEATURED.length].company.name)}</button>
            </div>
          </div>
          <Fork baseline={d.metric.baseline} decimals={d.metric.decimals} period={d.reportingPeriod.label} next={d.nextPeriod.label} />
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [report, setReport] = useState<InsufficientReport | null>(null);
  const [archive, setArchive] = useState<ArchiveEntry[] | null>(null);
  useEffect(() => { api.archive().then(setArchive).catch(() => setArchive([])); }, []);
  useReveal(archive);
  const strip = (archive ?? []).filter((e, k, a) => a.findIndex((x) => x.exchange === e.exchange && x.symbol === e.symbol) === k);

  return (
    <main id="main">
      <section className="hero">
        <div className="wrap">
          <h1><span className="up">Same filing.</span><span className="down">Opposite calls.</span></h1>
          <p className="lede">
            Enter any listed company. We find its latest official results, read them, and set out one testable question with a bull case and a bear case. Every figure links to its page.
          </p>
          <SearchPanel onReport={setReport} />
        </div>
      </section>

      {strip.length > 0 && (
        <nav className="strip" aria-label="Companies already debated">
          <div className="wrap">
            <span className="strip-label">Already debated</span>
            <ul>{strip.map((e) => <li key={e.id}><Link to={`/d/${e.id}`}>{shortCo(e.company)} <small>{e.exchange}: {e.symbol}</small></Link></li>)}</ul>
          </div>
        </nav>
      )}

      {report && (
        <section className="block"><div className="wrap"><Report r={report} /></div></section>
      )}

      <FeaturedSwitcher />

      <section className="block" data-reveal>
        <div className="wrap">
          <p className="pull">Both sides read the same documents.<span>Only the conclusion differs.</span></p>
        </div>
      </section>

      <section className="block" data-reveal>
        <div className="wrap">
          <h2 className="h2">What happens when you press Generate</h2>
          <p className="intro">The search runs on the site's server at that moment, so the documents are the latest the company has published.</p>
          <ol className="steps">
            <li><h3>Find</h3><p>Searches the company's investor-relations site, stock-exchange filings and, for US companies, SEC EDGAR for the latest results release, presentation or filing.</p></li>
            <li><h3>Read</h3><p>Opens the documents themselves, keeps page numbers, and records the reporting period and publication date.</p></li>
            <li><h3>Debate</h3><p>Picks a margin the company reports every period, states three agreed facts, then writes both cases with a source beside each figure.</p></li>
            <li><h3>Settle</h3><p>When the next period's figure is published, it is recorded alongside the original debate, which is never edited.</p></li>
          </ol>
        </div>
      </section>

      <section className="block" data-reveal>
        <div className="wrap">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", flexWrap: "wrap" }}>
            <h2 className="h2">Recent debates</h2>
            {archive && <Link to="/archive">View all ({archive.length})</Link>}
          </div>
          {archive ? <Board items={archive.slice(0, 8)} /> : <p className="skeleton">Loading the archive…</p>}
        </div>
      </section>
    </main>
  );
}
