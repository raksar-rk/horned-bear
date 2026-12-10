import { Link, NavLink } from "react-router-dom";
import type { Citation, SourceDoc } from "../shared/types";
import { citeHref } from "./api";
import { ThemeToggle } from "./terminal";

export function Masthead() {
  return (
    <header className="mast">
      <div className="wrap">
        <Link to="/" className="wordmark" aria-label="Bull vs Bear home">
          <span className="b">Bull</span><span className="vs">vs</span><span className="r">Bear</span>
        </Link>
        <div className="mast-right">
          <nav aria-label="Main">
            <NavLink to="/" end>Search</NavLink>
            <NavLink to="/archive">Archive</NavLink>
            <NavLink to="/method">How it works</NavLink>
            <NavLink to="/status">Status</NavLink>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div>
          <strong>Bull vs Bear</strong>
          <p>Two cases built from the same official documents. Every figure links to the page it came from.</p>
          <p>Not investment advice. Check the source documents before you rely on any number.</p>
        </div>
        <div>
          <strong>Data</strong>
          <p>Company filings and releases, found with Tavily web search and SEC EDGAR.</p>
          <p>Listings from Alpha Vantage and the SEC ticker file.</p>
        </div>
        <div>
          <strong>Site</strong>
          <p><Link to="/method">Method and fairness rules</Link></p>
          <p><Link to="/archive">All debates</Link></p>
          <p><Link to="/status">Service status and self-test</Link></p>
          <p><a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); document.getElementById("main")?.focus(); }}>Back to top</a></p>
        </div>
      </div>
    </footer>
  );
}

/** Circular rubber-stamp badge (a nod to Niccolò Miranda's stamp mark). */
export function Stamp({ ring, center, color = "#14213D", fill = "#F2C14E", spin = false, label, enter = false }: { ring: string; center: string; color?: string; fill?: string; spin?: boolean; label: string; enter?: boolean }) {
  const id = `ring-${ring.replace(/\W+/g, "")}`;
  const text = `${ring} ✦ ${ring} ✦ `;
  return (
    <svg className={`stamp${spin ? " spin" : ""}${enter ? " stamp-in" : ""}`} viewBox="0 0 120 120" role="img" aria-label={label}>
      <circle cx="60" cy="60" r="57" fill={fill} stroke={color} strokeWidth="2.5" />
      <circle cx="60" cy="60" r="38" fill="none" stroke={color} strokeWidth="1.5" />
      <defs><path id={id} d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs>
      <g className="ring">
        <text fill={color}><textPath href={`#${id}`} textLength="285">{text}</textPath></text>
      </g>
      <text x="60" y="64" textAnchor="middle" fill={color} style={{ font: "800 15px var(--sans)", letterSpacing: 0 }}>{center}</text>
    </svg>
  );
}

/** The signature graphic: last reported figure forks into the Bull and Bear paths. */
export function Fork({ baseline, decimals, period, next, actual, compact = false }: { baseline: number; decimals: number; period: string; next: string; actual?: number | null; compact?: boolean }) {
  const b = `${baseline.toFixed(decimals)}%`;
  const y0 = 120;
  let ay = y0;
  if (actual != null) {
    const f = Math.pow(10, decimals);
    const diff = Math.round(actual * f) - Math.round(baseline * f);
    ay = diff === 0 ? y0 : y0 - Math.sign(diff) * Math.min(72, 30 + Math.abs(diff) * 8);
  }
  return (
    <svg className="fork" viewBox="0 0 560 240" role="img" aria-label={`Last reported ${b} for ${period}. Bull expects above ${b} for ${next}; Bear expects below.${actual != null ? ` Actual: ${actual.toFixed(decimals)}%.` : ""}`}>
      <line x1="470" y1="24" x2="470" y2="216" stroke="var(--muted)" strokeDasharray="4 5" />
      <text className="lbl m" x="470" y="16" textAnchor="middle">{next}</text>
      <path className="p bull" d={`M70,${y0} C230,${y0} 320,48 470,48`} stroke="var(--pine)" />
      <path className="p bear" d={`M70,${y0} C230,${y0} 320,192 470,192`} stroke="var(--garnet)" />
      <circle className="base" cx="70" cy={y0} r="8" />
      <text className="big" x="22" y="92">{b}</text>
      <text className="lbl m" x="22" y="150">{period}{compact ? "" : ", reported"}</text>
      <text className="lbl bull" x="462" y="40" textAnchor="end">Bull: above {b}</text>
      <text className="lbl bear" x="462" y="214" textAnchor="end">Bear: below {b}</text>
      {actual != null && (
        <g className="actual">
          <circle cx="470" cy={ay} r="11" fill="var(--marker)" stroke="var(--ink)" strokeWidth="3" />
          <text className="lbl" x="488" y={ay + 5} style={{ fontWeight: 800 }}>{actual.toFixed(decimals)}%</text>
        </g>
      )}
    </svg>
  );
}

export function CiteChip({ c, sources }: { c: Citation; sources: SourceDoc[] }) {
  const s = sources.find((x) => x.id === c.sourceId);
  if (!s) return null;
  return (
    <a className="cite" href={citeHref(s.url, c.locator)} target="_blank" rel="noopener noreferrer" title={`${s.title}, ${c.locator}`}>
      <b>{c.sourceId}</b> {c.locator}
    </a>
  );
}

export function Citations({ list, sources, quotes = true }: { list: Citation[]; sources: SourceDoc[]; quotes?: boolean }) {
  const withQuote = list.filter((c) => c.quote);
  return (
    <>
      {quotes && withQuote.map((c, i) => <blockquote key={i} className="qt">“{c.quote}”</blockquote>)}
      <div className="cites">{list.map((c, i) => <CiteChip key={i} c={c} sources={sources} />)}</div>
    </>
  );
}
