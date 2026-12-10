import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ArchiveEntry, Debate as DebateT, DebateView, Side, Thesis } from "../../shared/types";
import { api, fmtDate, local } from "../api";
import { Citations, CiteChip, Fork, Stamp } from "../components";
import { CountUp, MarketPanel, useReveal } from "../terminal";

function ThesisCol({ t, sources, hidden, id }: { t: Thesis; sources: DebateView["debate"]["sources"]; hidden: boolean; id: string }) {
  const name = t.side === "bull" ? "Bull" : "Bear";
  return (
    <article className={`side ${t.side}`} hidden={hidden} id={id} role="tabpanel" aria-labelledby={`${id}-tab`}>
      <h2>{name} case</h2>
      <span className="target">Prediction: {t.target}</span>
      <p className="prediction">{t.prediction}</p>
      {t.evidence.map((e, i) => (
        <div className="ev" key={i}>
          <span className="kind">Evidence {i + 1} of 2</span>
          <h3>{e.headline}</h3>
          <p>{e.text}</p>
          <Citations list={e.citations} sources={sources} />
        </div>
      ))}
      <div className="rebut">
        <h3>Rebuttal to the {t.side === "bull" ? "Bear" : "Bull"}'s strongest point: {t.rebuttal.against}</h3>
        <p>{t.rebuttal.text}</p>
        <Citations list={t.rebuttal.citations} sources={sources} />
      </div>
    </article>
  );
}

const SECTOR: Record<DebateT["sector"], string> = { bank: "Bank", it_services: "IT services", general: "Company-wide" };

/** The measure the debate is judged on, set like a type specimen (after Danilo De Marco's font cards). */
function Specimen({ d }: { d: DebateT }) {
  const calc = d.metric.key === "calc_operating_margin";
  const tags = [
    SECTOR[d.sector],
    calc ? "Calculated from reported lines" : "Stated by the company",
    `${d.metric.decimals} decimal place${d.metric.decimals > 1 ? "s" : ""}`,
    "Reported every quarter",
  ];
  return (
    <aside className="specimen" aria-label="The measure this debate is judged on">
      <p className="sp-name">{d.metric.label.replace(" (calculated)", "")}</p>
      <p className="sp-value">{d.metric.baseline.toFixed(d.metric.decimals)}%<small>{d.reportingPeriod.label}</small></p>
      <ul className="sp-tags">{tags.map((t) => <li key={t}>{t}</li>)}</ul>
      <p className="sp-why">{d.metric.why}</p>
    </aside>
  );
}

export default function Debate() {
  const { id = "" } = useParams();
  const [v, setV] = useState<DebateView | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Side>("bull");
  const [mine, setMine] = useState<Side | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState("");
  const [next, setNext] = useState<ArchiveEntry | null>(null);
  useReveal(v?.debate.id);

  useEffect(() => {
    setV(null); setError(""); setRevealed(false);
    api.debate(id).then((x) => { setV(x); document.title = `${x.debate.company.name}: ${x.debate.question} | Bull vs Bear`; })
      .catch((e) => setError((e as Error).message));
    setMine((local.get(`bb.side.${id}`) as Side) || null);
    api.archive().then((all) => { const k = all.findIndex((e) => e.id === id); setNext(all.length > 1 ? all[(k + 1) % all.length] : null); }).catch(() => undefined);
  }, [id]);

  if (error) return <main id="main" className="wrap skeleton"><h1 className="h2">Debate not found</h1><p>{error} Check the link, or <Link to="/">search for the company</Link> to create one.</p></main>;
  if (!v) return <main id="main" className="wrap skeleton">Loading debate…</main>;
  const d = v.debate;
  const o = v.outcome;
  const total = v.votes.bull + v.votes.bear;
  const bullPct = total ? Math.round((v.votes.bull / total) * 100) : 50;
  const url = `${window.location.origin}/d/${d.id}`;
  const due = Date.parse(d.nextPeriod.endDate) + 10 * 864e5 < Date.now();

  async function vote(side: Side) {
    setMine(side); local.set(`bb.side.${id}`, side);
    try { const r = await api.vote(id, side, local.voter()); setV((x) => (x ? { ...x, votes: r.votes } : x)); } catch { /* keep local choice */ }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* select manually */ }
  }
  async function check() {
    setChecking("Looking for the official figure…");
    try {
      const r = await api.results(id);
      setChecking(r.note);
      if (r.outcome) setV((x) => (x ? { ...x, outcome: r.outcome, status: "settled" } : x));
    } catch (e) { setChecking((e as Error).message); }
  }

  const winner = o?.result === "draw" ? "Draw" : o?.result === "bull" ? "Bull was right" : "Bear was right";

  return (
    <main id="main">
      <div className="dhead">
        <div className="wrap">
          <div>
            <p className="crumbs"><Link to="/archive">Archive</Link> / {d.company.name}</p>
            <p className="listing"><b>{d.company.exchange}: {d.company.symbol}</b><span>{d.company.name}</span><span>{d.company.exchangeName}, {d.company.currency}</span></p>
            <h1><mark className="q-mark">{d.question}</mark></h1>
            <p className="rule">{d.settlementRule}</p>
            <dl className="meta-grid">
              <dt>Reporting period</dt><dt>Documents published</dt><dt>Debate written</dt>
              <dd>{d.reportingPeriod.label}</dd><dd>by {fmtDate(d.infoCutoff)}</dd><dd>{fmtDate(d.debateDate)}</dd>
            </dl>
            {d.archiveNote && <p className="archive-note">{d.archiveNote}</p>}
          </div>
          <Fork baseline={d.metric.baseline} decimals={d.metric.decimals} period={d.reportingPeriod.label} next={d.nextPeriod.label} actual={revealed && o ? o.value : null} />
        </div>
      </div>

      <MarketPanel listing={d.company} />

      <section className="block common" data-reveal>
        <div className="wrap">
          <div className="common-head">
            <div>
              <h2 className="h2">Three facts both sides accept</h2>
              <p className="intro">Taken from the documents listed under Sources, all published by {fmtDate(d.infoCutoff)}.</p>
            </div>
            <Specimen d={d} />
          </div>
          <ul className="facts">
            {d.facts.map((f, i) => (
              <li key={i}><p>{f.text}</p><Citations list={f.citations} sources={d.sources} quotes={false} /></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="block" data-reveal>
        <div className="wrap">
          <div className="tabs" role="tablist" aria-label="Choose a case to read">
            <button id="bull-tab" role="tab" className="bull" aria-selected={tab === "bull"} aria-controls="bull" onClick={() => setTab("bull")}>Bull case</button>
            <button id="bear-tab" role="tab" className="bear" aria-selected={tab === "bear"} aria-controls="bear" onClick={() => setTab("bear")}>Bear case</button>
          </div>
          <div className="sides">
            <ThesisCol id="bull" t={d.bull} sources={d.sources} hidden={tab !== "bull"} />
            <ThesisCol id="bear" t={d.bear} sources={d.sources} hidden={tab !== "bear"} />
          </div>
        </div>
      </section>

      <section className="block" data-reveal>
        <div className="wrap verdict">
          <div className="panel">
            <h2>Which case is stronger?</h2>
            <p>{o ? "Pick the side you found more convincing, then reveal the result." : "Pick a side. You can change your mind until the result is in."}</p>
            <div className="vote-row">
              <button className={`btn bull ${mine === "bull" ? "" : "off"}`} aria-pressed={mine === "bull"} onClick={() => vote("bull")}>I side with Bull</button>
              <button className={`btn bear ${mine === "bear" ? "" : "off"}`} aria-pressed={mine === "bear"} onClick={() => vote("bear")}>I side with Bear</button>
            </div>
            <div className="bar" role="img" aria-label={`${v.votes.bull} readers side with Bull, ${v.votes.bear} with Bear`}>
              <div className="b" style={{ width: `${bullPct}%` }} /><div className="r" style={{ width: `${100 - bullPct}%` }} />
            </div>
            <div className="bar-legend"><span>Bull {v.votes.bull}</span><span>{total} reader{total === 1 ? "" : "s"}</span><span>Bear {v.votes.bear}</span></div>
            <div className="share">
              <label htmlFor="share" className="sr-only">Permanent link</label>
              <input id="share" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
              <button className="btn ghost" onClick={copy}>{copied ? "Link copied" : "Copy link"}</button>
            </div>
          </div>

          <div className="panel">
            <div className="stamp-slot">
              {!o && <Stamp ring="AWAITING RESULTS" center={d.nextPeriod.label} spin label={`Awaiting ${d.nextPeriod.label} results`} />}
              {o && revealed && (
                <Stamp ring={winner.toUpperCase()} center={o.display} label={winner} enter
                  fill={o.result === "bull" ? "#DCECE4" : o.result === "bear" ? "#F3DFE2" : "#F2C14E"}
                  color={o.result === "bull" ? "#1F6F50" : o.result === "bear" ? "#A4243B" : "#14213D"} />
              )}
            </div>
            {!o && (
              <>
                <h2>Awaiting results</h2>
                <p>{d.company.name} has not yet published its {d.nextPeriod.label} figure. The period ends on {fmtDate(d.nextPeriod.endDate)}. The site checks for new results daily, and the original arguments stay as written.</p>
                {due && <button className="btn ghost" onClick={check} disabled={!!checking && checking.endsWith("…")}>Check for results now</button>}
                {checking && <p style={{ marginTop: "0.8rem" }} aria-live="polite">{checking}</p>}
              </>
            )}
            {o && !revealed && (
              <>
                <h2>The result is in</h2>
                <p>{d.company.name} has reported its {d.nextPeriod.label} {d.metric.label.toLowerCase()}. Make your pick first, then reveal the figure.</p>
                <button className="btn" onClick={() => setRevealed(true)}>Reveal the actual figure</button>
              </>
            )}
            {o && revealed && (
              <>
                <h2>{winner}</h2>
                <p className="reveal-figure mono"><CountUp value={o.value} decimals={Math.max(d.metric.decimals, (o.display.split(".")[1] || "").replace("%", "").length)} suffix="%" /></p>
                <p>{d.metric.label} for {o.period.label}, against {d.metric.baseline.toFixed(d.metric.decimals)}% in {d.reportingPeriod.label}. {o.result === "draw" ? "Unchanged at the reported precision, so neither side wins." : ""}{mine ? ` You sided with ${mine === "bull" ? "Bull" : "Bear"}.` : ""}</p>
                <div className="cites">
                  <a className="cite" href={o.source.url} target="_blank" rel="noopener noreferrer"><b>Source</b> {o.source.title}, {o.citation.locator}</a>
                </div>
                <p style={{ fontSize: "0.85rem", marginTop: "0.8rem" }}>Published {fmtDate(o.source.publishedDate)}. Recorded {fmtDate(o.recordedAt)} ({o.method === "automatic" ? "found automatically" : "entered by the editor"}). The arguments above are unchanged from {fmtDate(d.debateDate)}.</p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="block" data-reveal>
        <div className="wrap">
          <h2 className="h2">Sources</h2>
          <p className="intro">Both sides could use only these documents, all published by {fmtDate(d.infoCutoff)}.</p>
          <ul className="sources">
            {d.sources.map((s) => (
              <li key={s.id}>
                <span className="sid">{s.id}</span>
                <span>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                  <span className="sm">
                    {s.docType}, {s.publisher}. Published {fmtDate(s.publishedDate)}{s.publishedDateBasis ? ` (from ${s.publishedDateBasis})` : ""}.
                    {s.pages ? ` ${s.pages} pages.` : ""} {s.readVia === "editor" ? "Checked by the editor." : `Read via ${s.readVia}.`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="notes" style={{ marginTop: "1.5rem" }}>
            <strong>{d.generation.mode === "rule-based" ? "Written by rules, without AI" : d.generation.mode === "ai" ? `Worded by AI (${d.generation.model})` : "Written by the editor"}</strong>
            <ul>{d.generation.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
          {next && (
            <Link className="next-debate" to={`/d/${next.id}`}>
              <span>Next debate</span>
              <strong>{next.exchange}: {next.symbol}, {next.periodLabel}</strong>
              <em>{next.question}</em>
            </Link>
          )}
          <p style={{ fontSize: "0.85rem", color: "var(--muted)", marginTop: "1rem" }}>
            Citation chips like <CiteChip c={{ sourceId: d.sources[0]?.id ?? "S1", locator: "p. 1" }} sources={d.sources} /> open the document at that page where the browser supports it. Not investment advice.
          </p>
        </div>
      </section>
    </main>
  );
}
