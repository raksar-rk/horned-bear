// Find the latest official earnings documents for a listing, at request time.
// Order: SEC EDGAR (US filers) → web search (Tavily) restricted to the company's
// investor-relations site and exchange filing portals → open web search.
import type { Candidate, DocType, Listing } from "../../shared/types";
import { env } from "./env";
import { getJSON, hostOf } from "./http";
import { cikFor } from "./lookup";
import { irDomainFor } from "./listings";
import { store } from "./store";
import { datesIn } from "./analyze";

const FILING_PORTALS = ["bseindia.com", "nseindia.com", "sec.gov", "londonstockexchange.com", "sedarplus.ca", "hkexnews.hk", "asx.com.au"];
const PRESS_WIRES = ["businesswire.com", "prnewswire.com", "globenewswire.com", "newswire.ca", "rns-pdf.londonstockexchange.com"];
const NOT_OFFICIAL = [
  "moneycontrol.com", "economictimes.indiatimes.com", "livemint.com", "business-standard.com", "reuters.com", "bloomberg.com",
  "marketscreener.com", "seekingalpha.com", "finance.yahoo.com", "investing.com", "screener.in", "trendlyne.com", "tickertape.in",
  "fool.com", "wsj.com", "ft.com", "cnbc.com", "zeebiz.com", "ndtvprofit.com", "goodreturns.in", "scribd.com", "annualreports.com",
  "stockanalysis.com", "macrotrends.net", "wikipedia.org", "youtube.com", "x.com", "linkedin.com",
];

const GENERIC = new Set(["bank", "industries", "financial", "finance", "services", "technologies", "systems", "corporation", "international", "global", "national", "first", "power", "steel", "motors", "energy"]);

export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\b(limited|ltd|inc|plc|corp(oration)?|company|the|group|holdings?|india|of|and|ads)\b/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

export function isOfficialHost(host: string, listing: Listing, text = ""): boolean {
  if (!host) return false;
  if (NOT_OFFICIAL.some((d) => host === d || host.endsWith("." + d))) return false;
  // Exchange portals and press wires host every company's filings: require this company's name.
  if ([...FILING_PORTALS, ...PRESS_WIRES].some((d) => host === d || host.endsWith("." + d))) {
    const t = text.toLowerCase();
    const toks = nameTokens(listing.name);
    return !t || toks.some((k) => t.includes(k)) || t.includes(listing.symbol.toLowerCase());
  }
  const ir = listing.irDomain || irDomainFor(listing.name);
  if (ir && (host === ir || host.endsWith("." + ir))) return true;
  // Indian banks moved to RBI's ".bank.in" domains (e.g. hdfc.bank.in): match on the distinctive name word.
  if (host.endsWith(".bank.in")) {
    const first = nameTokens(listing.name).find((t) => !GENERIC.has(t));
    return !!first && host.split(".").some((p) => p === first || p.startsWith(first));
  }
  if (ir) return false;
  const core = host.split(".").slice(0, -1).join(".");
  return nameTokens(listing.name).some((t) => t.length >= 4 && core.split(/[.-]/).some((p) => p === t || p.startsWith(t)));
}

export function classify(url: string, title: string): DocType {
  const s = `${url} ${title}`.toLowerCase();
  if (/transcript|conference[- ]call|earnings[- ]call/.test(s)) return "Earnings call transcript";
  if (/fact[- ]?sheet|factsheet|investor[- ]sheet|data[- ]sheet|databook/.test(s)) return "Fact sheet";
  if (/presentation|investor[- ]deck|earnings[- ]deck|\bppt\b/.test(s)) return "Investor presentation";
  if (/press[- ]release|media[- ]release|earnings[- ]release|results[- ]announcement|news[- ]release|ex99|ex-99|announces .*results|reports .*quarter/.test(s)) return "Press release";
  if (/10-q|10-k|20-f|6-k|8-k|regulation 33|sec\.gov|bseindia|nseindia|outcome of board/.test(s)) return "Regulatory filing";
  if (/financial[- ]results|financial[- ]statements|auditor|finstatement/.test(s)) return "Financial statements";
  return "Other";
}

const TYPE_SCORE: Record<DocType, number> = {
  "Press release": 4, "Fact sheet": 4, "Investor presentation": 3, "Earnings call transcript": 3,
  "Regulatory filing": 2, "Financial statements": 2, Other: 0,
};

function yearHint(s: string): number {
  const years = [...s.matchAll(/20(\d{2})/g)].map((m) => 2000 + Number(m[1])).filter((y) => y <= new Date().getFullYear() + 1);
  return years.length ? Math.max(...years) : 0;
}

export function scoreCandidate(c: Omit<Candidate, "score">): number {
  let s = TYPE_SCORE[c.docType];
  if (c.official) s += 6;
  if (/\.pdf($|\?)/i.test(c.url)) s += 1;
  if (/annual[- ]report|sustainab|esg|brsr|notice of agm|postal ballot|agm[- ]speech|press-releases\?|\?page=/i.test(c.url + c.title)) s -= 6;
  if (!c.publishedDate) { const y = yearHint(c.url + " " + c.title); const now = new Date().getFullYear(); if (y) s += y >= now ? 1 : y === now - 1 ? 0 : -3; }
  return s;
}

/** Best-effort document date: search-index date, else a date written in the URL or title. */
export function candidateDate(url: string, title: string, published?: string | null): string | undefined {
  const today = new Date().toISOString().slice(0, 10);
  const ok = (d?: string) => (d && d >= "2000-01-01" && d <= today ? d : undefined);
  if (published) { const t = Date.parse(published); if (!Number.isNaN(t)) { const d = ok(new Date(t).toISOString().slice(0, 10)); if (d) return d; } }
  const u = decodeURIComponent(url);
  const pad = (n: string) => n.padStart(2, "0");
  const valid = (y: string, m: string, d: string) => +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31;
  // NSE/BSE style "DDMMYYYY" optionally followed by "HHMMSS"
  let m = u.match(/(?<!\d)([0-3]\d)([01]\d)(20\d{2})(?=\d{6}(?!\d)|(?!\d))/);
  if (m && valid(m[3], m[2], m[1])) { const d = ok(`${m[3]}-${m[2]}-${m[1]}`); if (d) return d; }
  m = u.match(/(?<!\d)(20\d{2})([01]\d)([0-3]\d)(?!\d)/);
  if (m && valid(m[1], m[2], m[3])) { const d = ok(`${m[1]}-${m[2]}-${m[3]}`); if (d) return d; }
  const t = datesIn(title)[0]; if (ok(t)) return t;
  m = u.match(/(?<!\d)(20\d{2})[-_/](0[1-9]|1[0-2])(?!\d)/);
  if (m) return ok(`${m[1]}-${pad(m[2])}-01`);
  return undefined;
}

/** Newest documents first: big bonus near the newest date found, penalty for stale ones. */
export function applyRecency(cands: Candidate[]): void {
  const dated = cands.map((c) => c.publishedDate).filter(Boolean).sort() as string[];
  const newest = dated.at(-1);
  if (!newest) return;
  const nt = Date.parse(newest);
  for (const c of cands) {
    if (!c.publishedDate) continue;
    const age = (nt - Date.parse(c.publishedDate)) / 864e5;
    c.score += age <= 50 ? 5 : age <= 120 ? 0 : -5;
  }
}

export interface TavilyResult { url: string; title: string; content: string; published_date?: string | null; score: number }

export async function tavilySearch(query: string, opts: { include_domains?: string[]; time_range?: string; topic?: "general" | "news"; max_results?: number } = {}): Promise<TavilyResult[]> {
  if (!env.tavilyKey) return [];
  const kv = store();
  const key = `cache/tavily/${opts.topic ?? "general"}/${query.toLowerCase().slice(0, 120)}|${(opts.include_domains ?? []).join(",")}`;
  const cached = await kv.get<{ at: string; results: TavilyResult[] }>(key);
  if (cached && Date.now() - Date.parse(cached.at) < (opts.topic === "news" ? 6 * 3600e3 : 864e5)) return cached.results;
  const body = {
    query, topic: opts.topic ?? "general", search_depth: "basic", max_results: opts.max_results ?? 10, include_published_date: true,
    ...(opts.time_range ? { time_range: opts.time_range } : {}),
    ...(opts.include_domains?.length ? { include_domains: opts.include_domains } : {}),
  };
  const r = await getJSON<{ results: TavilyResult[] }>("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.tavilyKey}` },
    body: JSON.stringify(body),
    timeoutMs: 9000,
  });
  await kv.set(key, { at: new Date().toISOString(), results: r.results ?? [] });
  return r.results ?? [];
}

interface SecSubmissions {
  filings: { recent: { accessionNumber: string[]; form: string[]; filingDate: string[]; reportDate: string[]; items: string[]; primaryDocument: string[] } };
}

async function secCandidates(listing: Listing, notes: string[]): Promise<Candidate[]> {
  if (!["NYSE", "NASDAQ", "US", "NYSE AMERICAN"].includes(listing.exchange)) return [];
  if (!env.secUserAgent) { notes.push("SEC_USER_AGENT not set, so EDGAR was skipped."); return []; }
  const cik = await cikFor(listing);
  if (!cik) return [];
  const ua = { "User-Agent": env.secUserAgent };
  const sub = await getJSON<SecSubmissions>(`https://data.sec.gov/submissions/CIK${cik}.json`, { headers: ua, timeoutMs: 6000 });
  const r = sub.filings.recent;
  const out: Candidate[] = [];
  for (let i = 0; i < r.form.length && out.length < 3; i++) {
    const form = r.form[i];
    const isEarnings8k = form === "8-K" && /2\.02/.test(r.items[i] || "");
    if (!isEarnings8k && form !== "10-Q" && form !== "6-K") continue;
    const acc = r.accessionNumber[i].replace(/-/g, "");
    const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc}`;
    let url = `${base}/${r.primaryDocument[i]}`;
    let title = `${listing.name} Form ${form} filed ${r.filingDate[i]}`;
    let docType: DocType = "Regulatory filing";
    if (form === "8-K" || form === "6-K") {
      try {
        const idx = await getJSON<{ directory: { item: { name: string }[] } }>(`${base}/index.json`, { headers: ua, timeoutMs: 5000 });
        const ex = idx.directory.item.map((x) => x.name).find((n) => /ex-?99[._-]?1|ex991|exhibit99/i.test(n) && /\.html?$/i.test(n));
        if (ex) { url = `${base}/${ex}`; title = `${listing.name} earnings release (Form ${form} Exhibit 99.1), filed ${r.filingDate[i]}`; docType = "Press release"; }
        else if (form === "6-K") continue;
      } catch { if (form === "6-K") continue; }
    }
    out.push({ url, title, publishedDate: r.filingDate[i], official: true, docType, via: "sec", score: 0 });
  }
  return out.map((c) => ({ ...c, score: scoreCandidate(c) + 2 }));
}

export interface DiscoverOptions { periodHint?: string; max?: number }

export async function discover(listing: Listing, opts: DiscoverOptions = {}): Promise<{ candidates: Candidate[]; considered: Candidate[]; notes: string[] }> {
  const notes: string[] = [];
  const all: Candidate[] = [];
  try { all.push(...(await secCandidates(listing, notes))); } catch (e) { notes.push(`EDGAR lookup failed: ${(e as Error).message}`); }

  if (!env.tavilyKey) notes.push("TAVILY_API_KEY not set: web search for filings is disabled.");
  else {
    const name = listing.name.replace(/\s*\(ADS\)\s*/, "");
    const ir = listing.irDomain || irDomainFor(name);
    const hint = opts.periodHint ? ` ${opts.periodHint}` : "";
    const queries: { q: string; include_domains?: string[] }[] = [];
    if (ir) queries.push({ q: `${name} quarterly results press release fact sheet${hint}`, include_domains: [ir] });
    queries.push({ q: `${name} quarterly financial results earnings release investor presentation${hint}` });
    if (listing.country === "India") queries.push({ q: `${name} financial results quarter ended${hint}`, include_domains: ["bseindia.com", "nseindia.com"] });
    const settled = await Promise.allSettled(queries.map((x) => tavilySearch(x.q, { include_domains: x.include_domains, time_range: "year" })));
    settled.forEach((s, i) => {
      if (s.status === "rejected") { notes.push(`Web search failed for "${queries[i].q}": ${s.reason?.message ?? s.reason}`); return; }
      for (const r of s.value) {
        const host = hostOf(r.url);
        const c: Omit<Candidate, "score"> = {
          url: r.url, title: r.title || r.url, publishedDate: candidateDate(r.url, r.title || "", r.published_date),
          official: isOfficialHost(host, listing, `${r.title} ${r.url} ${(r.content || "").slice(0, 400)}`), docType: classify(r.url, r.title || ""), via: "tavily", snippet: r.content?.slice(0, 240),
        };
        all.push({ ...c, score: scoreCandidate(c) });
      }
    });
  }

  const byUrl = new Map<string, Candidate>();
  for (const c of all) { const k = c.url.split("#")[0]; if (!byUrl.has(k) || byUrl.get(k)!.score < c.score) byUrl.set(k, c); }
  const pool = [...byUrl.values()];
  applyRecency(pool.filter((c) => c.official));
  const considered = pool.sort((a, b) => b.score - a.score);
  // Evidence comes only from official sources; keep variety of document types.
  const picked: Candidate[] = [];
  const max = opts.max ?? 3;
  // First pass: one document per type (release, fact sheet, presentation, transcript, filing);
  // second pass fills any remaining slots with the next best official documents.
  const officials = considered.filter((c) => c.official && c.docType !== "Other");
  for (const c of officials) {
    if (picked.length >= max) break;
    if (!picked.some((p) => p.docType === c.docType)) picked.push(c);
  }
  for (const c of [...officials, ...considered.filter((c) => c.official && c.docType === "Other")]) {
    if (picked.length >= max) break;
    if (!picked.includes(c)) picked.push(c);
  }
  if (!picked.length && considered.length) notes.push("Search found pages, but none from the company, a press wire, or an exchange/regulator, so they were not used as evidence.");
  return { candidates: picked, considered: considered.slice(0, 12), notes };
}
