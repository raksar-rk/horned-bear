// Terminal-style pieces: theme toggle, ticker tape, price chart, key stats, news, motion helpers.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Listing } from "../shared/types";
import { fmtDate, local } from "./api";

// ---------------------------------------------------------------- theme

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  function flip() {
    const next = !dark;
    const root = document.documentElement;
    root.classList.add("theme-anim");
    if (next) root.dataset.theme = "dark"; else delete root.dataset.theme;
    local.set("bb.theme", next ? "dark" : "light");
    setDark(next);
    window.setTimeout(() => root.classList.remove("theme-anim"), 350);
  }
  return (
    <button className="theme-toggle" onClick={flip} aria-pressed={dark} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
      {dark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      )}
      {dark ? "Light" : "Dark"}
    </button>
  );
}

// ---------------------------------------------------------------- tape

type TapeRow = { id: string; exchange: string; symbol: string; company: string; status: string; result?: string; last: number | null; change1w: number | null; currency: string };

export function TickerTape() {
  const [rows, setRows] = useState<TapeRow[] | null>(null);
  useEffect(() => { fetch("/api/tape").then((r) => r.json()).then(setRows).catch(() => setRows([])); }, []);
  if (!rows || !rows.length) return <div className="tape" aria-hidden="true" style={{ height: 33 }} />;
  const items = [...rows, ...rows]; // doubled so the loop is seamless
  return (
    <div className="tape" role="region" aria-label="Debated companies, last weekly close and weekly change">
      <div className="tape-inner">
        {items.map((r, i) => (
          <Link key={`${r.id}-${i}`} to={`/d/${r.id}`} tabIndex={i >= rows.length ? -1 : 0} aria-hidden={i >= rows.length}>
            <b>{r.exchange}:{r.symbol}</b>
            {r.last != null && <span>{fmtPrice(r.last, r.currency)}</span>}
            {r.change1w != null && <span className={r.change1w >= 0 ? "up" : "dn"}>{r.change1w >= 0 ? "▲" : "▼"} {Math.abs(r.change1w).toFixed(2)}%</span>}
            <span className="st">{r.status === "open" ? "debate open" : r.result === "draw" ? "draw" : `${r.result} won`}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function fmtPrice(v: number, currency: string) {
  const sym: Record<string, string> = { INR: "₹", USD: "$", GBP: "£", EUR: "€", GBX: "", CAD: "C$", JPY: "¥", HKD: "HK$", BRL: "R$" };
  const s = v >= 1000 ? v.toLocaleString(currency === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: 0 }) : v.toFixed(2);
  return currency === "GBX" ? `${s}p` : `${sym[currency] ?? ""}${s}`;
}

// ---------------------------------------------------------------- motion helpers

/** Adds .in to [data-reveal] elements as they scroll into view (once). */
export function useReveal(dep: unknown) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]:not(.in)"));
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
}

/** Counts up to a number once (used for the revealed result). */
export function CountUp({ value, decimals, suffix = "" }: { value: number; decimals: number; suffix?: string }) {
  const [v, setV] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? value : 0));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(value); return; }
    const t0 = performance.now(); const dur = 900; let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(value * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{v.toFixed(decimals)}{suffix}</>;
}

// ---------------------------------------------------------------- market panel

export interface MarketSnapshot {
  avSymbol: string; interval: "daily" | "weekly"; currency: string; asOf: string; last: number; change1w: number; change1y: number | null;
  high52: number; low52: number; avgWeeklyVolume: number | null; series: { d: string; c: number }[]; source: string;
}
export interface NewsItem { title: string; url: string; source: string; date?: string; snippet: string }

export function useMarket(listing: Listing | null) {
  const [data, setData] = useState<{ market: MarketSnapshot | null; marketNote?: string; news: NewsItem[]; newsNote?: string } | null>(null);
  useEffect(() => {
    if (!listing) return;
    setData(null);
    fetch("/api/market", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listing }) })
      .then((r) => r.json()).then(setData).catch(() => setData({ market: null, marketNote: "Market data unavailable.", news: [] }));
  }, [listing?.exchange, listing?.symbol]);
  return data;
}

export function PriceChart({ series, currency }: { series: { d: string; c: number }[]; currency: string }) {
  const W = 640, H = 220, P = { l: 8, r: 64, t: 12, b: 26 };
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const { pts, min, max, up } = useMemo(() => {
    const cs = series.map((s) => s.c);
    const min = Math.min(...cs), max = Math.max(...cs);
    const span = max - min || 1;
    const pts = series.map((s, i) => [P.l + (i / Math.max(1, series.length - 1)) * (W - P.l - P.r), P.t + (1 - (s.c - min) / span) * (H - P.t - P.b)] as const);
    return { pts, min, max, up: series.at(-1)!.c >= series[0].c };
  }, [series]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${d} L${pts.at(-1)![0]},${H - P.b} L${pts[0][0]},${H - P.b} Z`;
  const color = up ? "var(--pine)" : "var(--garnet)";
  const mid = (min + max) / 2;
  const y = (v: number) => P.t + (1 - (v - min) / (max - min || 1)) * (H - P.t - P.b);
  function move(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const k = Math.round(((x - P.l) / (W - P.l - P.r)) * (series.length - 1));
    setHover(Math.max(0, Math.min(series.length - 1, k)));
  }
  const h = hover != null ? series[hover] : null;
  return (
    <>
      <svg ref={ref} className="price-chart" viewBox={`0 0 ${W} ${H}`} role="img" onPointerMove={move} onPointerLeave={() => setHover(null)}
        aria-label={`Closing price over the last year, from ${fmtPrice(series[0].c, currency)} to ${fmtPrice(series.at(-1)!.c, currency)}`}>
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.22" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient>
        </defs>
        {[max, mid, min].map((v) => (
          <g key={v}><line className="grid" x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} /><text className="axis" x={W - P.r + 6} y={y(v) + 4}>{fmtPrice(v, currency)}</text></g>
        ))}
        <path className="area" d={area} fill="url(#pc-fill)" />
        <path className="line" d={d} stroke={color} pathLength={1} />
        <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="4" fill={color} />
        <text className="axis" x={P.l} y={H - 6}>{fmtDate(series[0].d)}</text>
        <text className="axis" x={W - P.r} y={H - 6} textAnchor="end">{fmtDate(series.at(-1)!.d)}</text>
        {hover != null && (
          <g><line className="cross" x1={pts[hover][0]} x2={pts[hover][0]} y1={P.t} y2={H - P.b} /><circle cx={pts[hover][0]} cy={pts[hover][1]} r="4" fill="var(--paper)" stroke={color} strokeWidth="2" /></g>
        )}
      </svg>
      <p className="readout" aria-live="polite">{h ? `${fmtDate(h.d)}: ${fmtPrice(h.c, currency)}` : "Hover the chart to read a close."}</p>
    </>
  );
}

export function MarketPanel({ listing }: { listing: Listing }) {
  const data = useMarket(listing);
  const m = data?.market;
  const pos = m ? ((m.last - m.low52) / (m.high52 - m.low52 || 1)) * 100 : 0;
  const [shown, setShown] = useState(false);
  useEffect(() => { if (m) { const t = setTimeout(() => setShown(true), 300); return () => clearTimeout(t); } }, [m]);
  return (
    <section className="block market-block" data-reveal>
      <div className="wrap">
        <div className="market">
          <div className="tpanel">
            <header><span><span className="dot" aria-hidden="true" /><b>{listing.exchange}:{listing.symbol}</b> share price, 1 year</span><span>{m ? `${m.avSymbol}, ${m.interval} close` : ""}</span></header>
            <div className="body">
              {!data && <p className="readout">Loading prices…</p>}
              {data && !m && <p className="fine" style={{ marginTop: 0 }}>{data.marketNote ?? "Share price not available for this listing."}</p>}
              {m && (
                <>
                  <div className="quote-row">
                    <span className="quote-last mono">{fmtPrice(m.last, m.currency)}</span>
                    <span className={`chg ${m.change1w >= 0 ? "up" : "dn"}`}>{m.change1w >= 0 ? "▲" : "▼"} {Math.abs(m.change1w).toFixed(2)}% 1W</span>
                    {m.change1y != null && <span className={`chg ${m.change1y >= 0 ? "up" : "dn"}`}>{m.change1y >= 0 ? "▲" : "▼"} {Math.abs(m.change1y).toFixed(2)}% 1Y</span>}
                  </div>
                  <PriceChart series={m.series} currency={m.currency} />
                </>
              )}
            </div>
          </div>
          <div className="tpanel">
            <header><span><b>Key stats</b></span><span>{m ? `as of ${fmtDate(m.asOf)}` : ""}</span></header>
            <div className="body">
              {m ? (
                <>
                  <dl className="stats">
                    <div className="stat"><dt>Last {m.interval === "daily" ? "" : "weekly "}close</dt><dd>{fmtPrice(m.last, m.currency)}</dd></div>
                    <div className="stat"><dt>1-week change</dt><dd className={m.change1w >= 0 ? "ok" : "bad"}>{m.change1w >= 0 ? "+" : ""}{m.change1w.toFixed(2)}%</dd></div>
                    <div className="stat"><dt>52-week high</dt><dd>{fmtPrice(m.high52, m.currency)}</dd></div>
                    <div className="stat"><dt>52-week low</dt><dd>{fmtPrice(m.low52, m.currency)}</dd></div>
                    <div className="stat"><dt>1-year return</dt><dd className={(m.change1y ?? 0) >= 0 ? "ok" : "bad"}>{m.change1y == null ? "n/a" : `${m.change1y >= 0 ? "+" : ""}${m.change1y.toFixed(2)}%`}</dd></div>
                    <div className="stat"><dt>Avg {m.interval === "daily" ? "daily" : "weekly"} volume</dt><dd>{m.avgWeeklyVolume ? m.avgWeeklyVolume.toLocaleString(m.currency === "INR" ? "en-IN" : "en-US") : "n/a"}</dd></div>
                  </dl>
                  <div className="range52" aria-hidden="true"><i style={{ left: `${shown ? pos : 0}%` }} /></div>
                  <div className="range52-l"><span>52W low</span><span>where it trades now</span><span>52W high</span></div>
                  <p className="fine">{m.interval === "daily" ? "Daily" : "Weekly"} closing prices from {m.source.replace(/ \(.*\)$/, "")}, delayed. Market cap and P/E need a paid data plan, so they are not shown. Prices are context only; the debate is settled by the company's reported figure.</p>
                </>
              ) : <p className="fine" style={{ marginTop: 0 }}>{data ? "No price data." : "Loading…"}</p>}
            </div>
          </div>
        </div>
        <div className="tpanel" style={{ marginTop: "var(--gap)" }}>
          <header><span><b>Recent news</b> about {listing.name.replace(/\s*\(ADS\)/, "")}</span><span>last 30 days, not used as evidence</span></header>
          <div className="body" style={{ paddingTop: "0.3rem", paddingBottom: "0.3rem" }}>
            {!data && <p className="readout">Loading headlines…</p>}
            {data && !data.news.length && <p className="fine">{data.newsNote ?? "No recent headlines found."}</p>}
            {data && data.news.length > 0 && (
              <ul className="news">
                {data.news.map((n) => (
                  <li key={n.url}>
                    <time dateTime={n.date}>{n.date ? fmtDate(n.date) : "undated"}</time>
                    <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                    <small>{n.source}</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
