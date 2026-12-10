// Company/ticker lookup: curated Indian list + Alpha Vantage SYMBOL_SEARCH + SEC ticker file.
import type { Listing } from "../../shared/types";
import { EXCHANGES } from "../../shared/types";
import { env } from "./env";
import { getJSON } from "./http";
import { searchCurated } from "./listings";
import { store } from "./store";

const AV_SUFFIX: Record<string, string> = {
  BSE: "BSE", LON: "LSE", TRT: "TSX", TRV: "TSXV", DEX: "XETRA", FRK: "FRA", SHH: "SSE", SHZ: "SZSE",
  SAO: "B3", AMS: "AMS", PAR: "EPA", HKG: "HKEX", TYO: "TSE",
};

interface AvMatch {
  "1. symbol": string; "2. name": string; "3. type": string; "4. region": string; "8. currency": string; "9. matchScore": string;
}

export interface LookupResult { listings: Listing[]; notes: string[] }

async function alphaVantage(q: string, notes: string[]): Promise<Listing[]> {
  if (!env.alphaVantageKey) { notes.push("Alpha Vantage key not set: showing curated and SEC listings only."); return []; }
  const key = `cache/av/${q.toLowerCase().slice(0, 80)}`;
  const kv = store();
  const cached = await kv.get<{ at: string; rows: AvMatch[] }>(key);
  let rows: AvMatch[] | undefined;
  if (cached && Date.now() - Date.parse(cached.at) < 30 * 864e5) rows = cached.rows;
  if (!rows) {
    const url = `https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=${encodeURIComponent(q)}&apikey=${env.alphaVantageKey}`;
    try {
      type AvResp = { bestMatches?: AvMatch[]; Note?: string; Information?: string };
      let r = await getJSON<AvResp>(url, { timeoutMs: 6000 });
      // The free tier also limits bursts (about 1 request per second): wait once and retry.
      if (!r.bestMatches && /second|burst|spread out/i.test(r.Information ?? r.Note ?? "")) {
        await new Promise((ok) => setTimeout(ok, 1300));
        r = await getJSON<AvResp>(url, { timeoutMs: 6000 });
      }
      if (!r.bestMatches) {
        const msg = r.Information ?? r.Note ?? "";
        notes.push(/per day|daily/i.test(msg)
          ? "Alpha Vantage's daily lookup limit is used up; showing curated and SEC listings only."
          : "Alpha Vantage was busy; showing curated and SEC listings only. Try again in a moment.");
        return [];
      }
      rows = r.bestMatches;
      await kv.set(key, { at: new Date().toISOString(), rows });
    } catch (e) {
      notes.push(`Alpha Vantage lookup failed (${(e as Error).message}).`);
      return [];
    }
  }
  return rows
    .filter((m) => m["3. type"] === "Equity" && Number(m["9. matchScore"]) >= 0.3)
    .map((m) => {
      const raw = m["1. symbol"];
      const dot = raw.lastIndexOf(".");
      const suffix = dot > 0 ? raw.slice(dot + 1) : "";
      const exchange = AV_SUFFIX[suffix] ?? (m["4. region"] === "United States" ? "US" : suffix || m["4. region"]);
      const meta = EXCHANGES[exchange];
      return {
        name: prettyName(m["2. name"]),
        symbol: suffix ? raw.slice(0, dot) : raw,
        exchange,
        exchangeName: meta?.name ?? m["4. region"],
        country: meta?.country ?? m["4. region"],
        currency: m["8. currency"] || meta?.currency || "",
        source: "alphavantage" as const,
      };
    });
}

type SecFile = { fields: string[]; data: [number, string, string, string][] };

async function secTickers(): Promise<SecFile | null> {
  const kv = store();
  const cached = await kv.get<{ at: string; file: SecFile }>("cache/sec/tickers");
  if (cached && Date.now() - Date.parse(cached.at) < 7 * 864e5) return cached.file;
  if (!env.secUserAgent) return cached?.file ?? null;
  try {
    const file = await getJSON<SecFile>("https://www.sec.gov/files/company_tickers_exchange.json", {
      headers: { "User-Agent": env.secUserAgent }, timeoutMs: 7000,
    });
    await kv.set("cache/sec/tickers", { at: new Date().toISOString(), file });
    return file;
  } catch { return cached?.file ?? null; }
}

async function sec(q: string, notes: string[]): Promise<Listing[]> {
  const file = await secTickers();
  if (!file) { if (!env.secUserAgent) notes.push("SEC_USER_AGENT not set: US exchange names come from Alpha Vantage only."); return []; }
  const up = q.trim().toUpperCase();
  const low = q.trim().toLowerCase();
  const hits = file.data.filter(([, name, ticker]) => ticker === up || (low.length >= 3 && name.toLowerCase().startsWith(low)));
  return hits.slice(0, 6).map(([cik, name, ticker, exch]) => {
    const exchange = (exch || "US").toUpperCase() === "NASDAQ" ? "NASDAQ" : (exch || "US").toUpperCase();
    return {
      name: prettyName(name), symbol: ticker, exchange,
      exchangeName: EXCHANGES[exchange]?.name ?? exch,
      country: "United States", currency: "USD", source: "sec" as const,
      cik: String(cik).padStart(10, "0"),
    };
  });
}

/** SEC lists names in capitals ("MICROSOFT CORP"); show them as "Microsoft Corp". */
export function prettyName(n: string): string {
  if (n !== n.toUpperCase()) return n;
  return n.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Inc|Corp|Ltd|Plc|Co|Llc|Sa|Nv|Ag)\b/g, (w) => w)
    .replace(/\b(Ii|Iii|Iv|Usa|Us|Uk|Ibm|Amd|Hp|Ge|At&t)\b/g, (w) => w.toUpperCase());
}

function nameKey(n: string) {
  return n.toLowerCase().replace(/\b(limited|ltd|inc|plc|corp(oration)?|company|co|ads|adr|the)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
}

export async function lookup(q: string): Promise<LookupResult> {
  const notes: string[] = [];
  const query = q.trim().slice(0, 60);
  if (query.length < 2) return { listings: [], notes: ["Type at least two characters."] };
  const [cur, av, us] = await Promise.all([Promise.resolve(searchCurated(query)), alphaVantage(query, notes), sec(query, notes)]);
  const out: Listing[] = [...cur];
  const usExch = new Set(["US", "NYSE", "NASDAQ", "NYSE AMERICAN", "OTC", "CBOE"]);
  const seen = (l: Listing) =>
    out.some((o) =>
      (o.exchange === l.exchange || (usExch.has(o.exchange) && usExch.has(l.exchange))) &&
      (o.symbol === l.symbol || nameKey(o.name) === nameKey(l.name)));
  // SEC gives the precise US exchange; prefer it over Alpha Vantage's generic "US".
  for (const l of us) if (!seen(l)) out.push(l);
  for (const l of av) {
    if (seen(l)) {
      const twin = out.find((o) => usExch.has(o.exchange) && o.symbol === l.symbol);
      if (twin && !twin.currency) twin.currency = l.currency;
      continue;
    }
    out.push(l);
  }
  return { listings: out.slice(0, 12), notes };
}

/** CIK for a US listing (needed for EDGAR filings). */
export async function cikFor(l: Listing): Promise<string | undefined> {
  if (l.cik) return l.cik;
  const file = await secTickers();
  const row = file?.data.find(([, , t]) => t === l.symbol.toUpperCase());
  return row ? String(row[0]).padStart(10, "0") : undefined;
}
