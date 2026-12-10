// Share price history and the stats we can derive from it, from Alpha Vantage's
// free TIME_SERIES_WEEKLY endpoint (one call returns the full history, so a
// company costs one request per refresh). Cached for 12 hours.
import type { Listing } from "../../shared/types";
import { env } from "./env";
import { getJSON } from "./http";
import { CURATED } from "./listings";
import { store } from "./store";

export interface MarketSnapshot {
  avSymbol: string; // symbol as the price provider knows it
  interval: "daily" | "weekly";
  currency: string;
  asOf: string; // last weekly bar date
  last: number;
  change1w: number; // %
  change1y: number | null; // %
  high52: number;
  low52: number;
  avgWeeklyVolume: number | null; // average volume per bar (per day for daily data)
  series: { d: string; c: number }[]; // last 12 months, oldest first
  source: string;
  fetchedAt: string;
}

const SUFFIX: Record<string, string> = {
  BSE: "BSE", NSE: "BSE", LSE: "LON", TSX: "TRT", TSXV: "TRV", XETRA: "DEX", FRA: "FRK",
  SSE: "SHH", SZSE: "SHZ", B3: "SAO", AMS: "AMS", EPA: "PAR",
};
const US = new Set(["US", "NYSE", "NASDAQ", "NYSE AMERICAN", "CBOE", "OTC"]);

/** Alpha Vantage symbol for a listing. Indian stocks use the BSE line keyed by the NSE-style name (RELIANCE.BSE). */
export function avSymbol(l: Pick<Listing, "symbol" | "exchange" | "name">): string | null {
  if (US.has(l.exchange)) return l.symbol;
  const sfx = SUFFIX[l.exchange];
  if (!sfx) return null;
  let sym = l.symbol;
  if (l.exchange === "BSE" && /^\d+$/.test(sym)) {
    const twin = CURATED.find((c) => c.exchange === "NSE" && c.name === l.name);
    if (!twin) return null;
    sym = twin.symbol;
  }
  return `${sym}.${sfx}`;
}

type Bar = { d: string; c: number; v: number };
type Weekly = { "Weekly Time Series"?: Record<string, { "4. close": string; "5. volume": string }>; Information?: string; Note?: string };

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const yearAgoIso = () => new Date(Date.now() - 372 * 864e5).toISOString().slice(0, 10);

/** EODHD: daily end-of-day bars (free plan covers US listings). */
async function fromEodhd(l: Listing): Promise<{ bars: Bar[]; sym: string } | string> {
  if (!env.eodhdKey) return "no key";
  if (!US.has(l.exchange)) return "not covered";
  const sym = `${l.symbol}.US`;
  const r = await getJSON<{ date: string; close: number; volume: number }[] | { error?: string }>(
    `https://eodhd.com/api/eod/${encodeURIComponent(sym)}?api_token=${env.eodhdKey}&fmt=json&from=${yearAgoIso()}`, { timeoutMs: 8000 }).catch((e) => ({ error: (e as Error).message }));
  if (!Array.isArray(r) || r.length < 10) return "no data";
  return { bars: r.map((x) => ({ d: x.date, c: x.close, v: x.volume })), sym };
}

/** Alpha Vantage: weekly bars, full history in one call (covers US, BSE, LSE, TSX…). */
async function fromAlphaVantage(l: Listing): Promise<{ bars: Bar[]; sym: string } | string> {
  const sym = avSymbol(l);
  if (!sym) return "not covered";
  if (!env.alphaVantageKey) return "no key";
  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_WEEKLY&symbol=${encodeURIComponent(sym)}&apikey=${env.alphaVantageKey}`;
  let r = await getJSON<Weekly>(url, { timeoutMs: 8000 });
  if (!r["Weekly Time Series"] && /second|burst|spread out/i.test(r.Information ?? r.Note ?? "")) { await wait(1300); r = await getJSON<Weekly>(url, { timeoutMs: 8000 }); }
  const ts = r["Weekly Time Series"];
  if (!ts) return /day|daily/i.test(r.Information ?? r.Note ?? "") ? "daily limit" : "no data";
  return { bars: Object.entries(ts).map(([d, v]) => ({ d, c: Number(v["4. close"]), v: Number(v["5. volume"]) })), sym };
}

/** Marketstack: daily bars, used as the last fallback (free plan: 100 requests a month). */
async function fromMarketstack(l: Listing): Promise<{ bars: Bar[]; sym: string } | string> {
  if (!env.marketstackKey) return "no key";
  if (!US.has(l.exchange)) return "not covered";
  const r = await getJSON<{ data?: { date: string; close: number; volume: number }[] }>(
    `https://api.marketstack.com/v2/eod?access_key=${env.marketstackKey}&symbols=${encodeURIComponent(l.symbol)}&date_from=${yearAgoIso()}&limit=400`, { timeoutMs: 8000 }).catch(() => ({ data: undefined }));
  if (!r.data || r.data.length < 10) return "no data";
  return { bars: r.data.map((x) => ({ d: x.date.slice(0, 10), c: x.close, v: x.volume })), sym: l.symbol };
}

const PROVIDERS = [
  { name: "EODHD", interval: "daily" as const, get: fromEodhd },
  { name: "Alpha Vantage", interval: "weekly" as const, get: fromAlphaVantage },
  { name: "Marketstack", interval: "daily" as const, get: fromMarketstack },
];

export function snapshotFrom(rowsIn: Bar[], l: Listing, sym: string, interval: "daily" | "weekly", source: string): MarketSnapshot | null {
  const rows = rowsIn.filter((x) => Number.isFinite(x.c) && x.c > 0).sort((a, b) => a.d.localeCompare(b.d));
  if (rows.length < 2) return null;
  const last = rows.at(-1)!;
  const weekAgo = rows.filter((x) => x.d <= isoMinusDays(last.d, 6)).at(-1) ?? rows.at(-2)!;
  const yearAgo = rows.filter((x) => x.d <= isoMinusDays(last.d, 364)).at(-1);
  const year = rows.filter((x) => x.d > isoMinusDays(last.d, 365));
  const vols = year.map((x) => x.v).filter((v) => v > 0);
  const pct = (a: number, b: number) => Math.round(((a - b) / b) * 10000) / 100;
  return {
    avSymbol: sym, interval, currency: l.currency, asOf: last.d, last: last.c,
    change1w: pct(last.c, weekAgo.c),
    change1y: yearAgo ? pct(last.c, yearAgo.c) : null,
    high52: Math.max(...year.map((x) => x.c)),
    low52: Math.min(...year.map((x) => x.c)),
    avgWeeklyVolume: vols.length ? Math.round(vols.reduce((a, b) => a + b, 0) / vols.length) : null,
    series: year.map(({ d, c }) => ({ d, c })),
    source, fetchedAt: new Date().toISOString(),
  };
}

export async function marketSnapshot(l: Listing, opts: { cachedOnly?: boolean } = {}): Promise<{ snap: MarketSnapshot | null; note?: string }> {
  const kv = store();
  const key = `cache/market/${l.exchange}:${l.exchange === "BSE" || l.exchange === "NSE" ? (avSymbol(l) ?? l.symbol) : l.symbol}`;
  const cached = await kv.get<MarketSnapshot>(key);
  if (cached && (opts.cachedOnly || Date.now() - Date.parse(cached.fetchedAt) < 12 * 3600e3)) return { snap: cached };
  if (opts.cachedOnly) return { snap: null };
  const reasons: string[] = [];
  for (const p of PROVIDERS) {
    try {
      const r = await p.get(l);
      if (typeof r === "string") { reasons.push(`${p.name}: ${r}`); continue; }
      const snap = snapshotFrom(r.bars, l, r.sym, p.interval, `${p.name} (${p.interval}, end of day)`);
      if (!snap) { reasons.push(`${p.name}: too little history`); continue; }
      await kv.set(key, snap);
      return { snap };
    } catch (e) { reasons.push(`${p.name}: ${(e as Error).message}`); }
  }
  const limit = reasons.some((r) => /daily limit/.test(r));
  return { snap: cached ?? null, note: cached ? "Showing the last saved prices." : limit ? "Today's free share-price lookups are used up; try again tomorrow." : `Share price not available for this listing (${reasons.join("; ")}).` };
}

function isoMinusDays(iso: string, days: number) {
  return new Date(Date.parse(iso) - days * 864e5).toISOString().slice(0, 10);
}
