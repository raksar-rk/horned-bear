// Types shared by the React frontend and the Netlify Functions.

export type Side = "bull" | "bear";
export type Result = "bull" | "bear" | "draw";

/** One exchange listing of a company, as shown in the "which listing?" picker. */
export interface Listing {
  name: string;
  symbol: string; // ticker as the exchange shows it, e.g. INFY, 500209, ACN
  exchange: string; // short code, e.g. NSE, BSE, NYSE, NASDAQ, LSE
  exchangeName: string; // readable name
  country: string; // e.g. India, United States
  currency: string; // e.g. INR, USD, GBX
  /** Where the listing came from: curated list, Alpha Vantage search, SEC ticker file. */
  source: "curated" | "alphavantage" | "sec";
  /** Investor-relations domain if known (helps the filing search). */
  irDomain?: string;
  /** Other listings of the same company (lets the cache key stay per exchange but share filings). */
  cik?: string; // SEC Central Index Key for US filers
}

export type DocType =
  | "Press release"
  | "Fact sheet"
  | "Investor presentation"
  | "Regulatory filing"
  | "Earnings call transcript"
  | "Financial statements"
  | "Other";

export interface SourceDoc {
  id: string; // S1, S2 ...
  title: string;
  url: string;
  publisher: string; // host name
  docType: DocType;
  publishedDate?: string; // YYYY-MM-DD
  publishedDateBasis?: "document text" | "PDF metadata" | "search index" | "SEC filing date" | "editor";
  pages?: number;
  official: boolean;
  /** How the text was read. */
  readVia: "direct PDF" | "direct HTML" | "search-provider extract" | "editor";
}

export interface Citation {
  sourceId: string;
  /** Human locator: "p. 4, Three months table" or "§ Outlook". */
  locator: string;
  /** Short verbatim excerpt (kept under ~25 words) so readers can find the spot. */
  quote?: string;
}

export interface Fact {
  text: string;
  citations: Citation[];
}

export interface Evidence {
  headline: string;
  text: string;
  citations: Citation[];
}

export interface Thesis {
  side: Side;
  prediction: string; // one sentence
  target: string; // e.g. "> 21.0%"
  evidence: Evidence[]; // exactly two
  rebuttal: { against: string; text: string; citations: Citation[] };
}

export interface Period {
  label: string; // "Q2 FY27" or "Quarter ended Sep 30, 2026"
  endDate: string; // YYYY-MM-DD
}

export interface MetricSpec {
  key: "nim" | "operating_margin" | "ebit_margin" | "ebitda_margin" | "gross_margin" | "calc_operating_margin";
  label: string;
  unit: "%";
  baseline: number;
  decimals: number;
  why: string;
}

export interface Debate {
  id: string;
  schema: 1;
  createdAt: string; // ISO timestamp the debate was written
  debateDate: string; // YYYY-MM-DD
  infoCutoff: string; // latest publication date of any document either side may use
  company: Listing;
  sector: "bank" | "it_services" | "general";
  reportingPeriod: Period;
  nextPeriod: Period;
  question: string;
  settlementRule: string;
  metric: MetricSpec;
  facts: Fact[];
  bull: Thesis;
  bear: Thesis;
  sources: SourceDoc[];
  generation: { mode: "rule-based" | "ai" | "editorial"; model?: string; notes: string[] };
  featured?: boolean;
  archiveNote?: string;
}

export interface Outcome {
  debateId: string;
  value: number;
  display: string;
  period: Period;
  source: SourceDoc;
  citation: Citation;
  recordedAt: string;
  result: Result;
  method: "automatic" | "editorial";
}

export interface DebateView {
  debate: Debate;
  outcome: Outcome | null;
  votes: { bull: number; bear: number };
  status: "open" | "settled";
  lastResultCheck?: string;
}

export interface InsufficientReport {
  kind: "insufficient";
  company: Listing;
  checkedAt: string;
  sources: SourceDoc[];
  found: string[];
  missing: string[];
}

export interface ArchiveEntry {
  id: string;
  company: string;
  symbol: string;
  exchange: string;
  periodLabel: string;
  nextLabel: string;
  question: string;
  metricLabel: string;
  baseline: string;
  createdAt: string;
  status: "open" | "settled";
  result?: Result;
  featured?: boolean;
}

// ---- generation job protocol (client drives three short steps) ----

export interface Candidate {
  url: string;
  title: string;
  publishedDate?: string;
  official: boolean;
  docType: DocType;
  score: number;
  via: "tavily" | "sec" | "curated";
  snippet?: string;
}

export interface StartResponse {
  kind: "cached" | "job" | "insufficient";
  debateId?: string;
  jobId?: string;
  candidates?: Candidate[];
  toRead?: number;
  report?: InsufficientReport;
  notes?: string[];
}

export interface ReadResponse {
  ok: boolean;
  url: string;
  title: string;
  pages?: number;
  via?: SourceDoc["readVia"];
  error?: string;
}

export interface ComposeResponse {
  kind: "debate" | "insufficient";
  debateId?: string;
  reused?: boolean;
  report?: InsufficientReport;
}

export const EXCHANGES: Record<string, { name: string; country: string; currency: string }> = {
  NSE: { name: "National Stock Exchange of India", country: "India", currency: "INR" },
  BSE: { name: "BSE (Bombay Stock Exchange)", country: "India", currency: "INR" },
  NYSE: { name: "New York Stock Exchange", country: "United States", currency: "USD" },
  NASDAQ: { name: "Nasdaq", country: "United States", currency: "USD" },
  US: { name: "US exchange (NYSE / Nasdaq / OTC)", country: "United States", currency: "USD" },
  LSE: { name: "London Stock Exchange", country: "United Kingdom", currency: "GBX" },
  TSX: { name: "Toronto Stock Exchange", country: "Canada", currency: "CAD" },
  TSXV: { name: "TSX Venture Exchange", country: "Canada", currency: "CAD" },
  XETRA: { name: "Xetra (Deutsche Börse)", country: "Germany", currency: "EUR" },
  FRA: { name: "Frankfurt Stock Exchange", country: "Germany", currency: "EUR" },
  SSE: { name: "Shanghai Stock Exchange", country: "China", currency: "CNY" },
  SZSE: { name: "Shenzhen Stock Exchange", country: "China", currency: "CNY" },
  B3: { name: "B3 (Brasil Bolsa Balcão)", country: "Brazil", currency: "BRL" },
  AMS: { name: "Euronext Amsterdam", country: "Netherlands", currency: "EUR" },
  EPA: { name: "Euronext Paris", country: "France", currency: "EUR" },
  HKEX: { name: "Hong Kong Stock Exchange", country: "Hong Kong", currency: "HKD" },
  TSE: { name: "Tokyo Stock Exchange", country: "Japan", currency: "JPY" },
};

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function debateIdFor(listing: Pick<Listing, "exchange" | "symbol">, periodEnd: string): string {
  return `${slug(listing.exchange)}-${slug(listing.symbol)}-${periodEnd}`;
}

export function companyKey(listing: Pick<Listing, "exchange" | "symbol">): string {
  return `${slug(listing.exchange)}-${slug(listing.symbol)}`;
}

/** Compare at the precision the company reports. Equal → draw. */
export function judge(baseline: number, actual: number, decimals: number): Result {
  const f = Math.pow(10, decimals);
  const a = Math.round(actual * f);
  const b = Math.round(baseline * f);
  if (a > b) return "bull";
  if (a < b) return "bear";
  return "draw";
}

export function fmtPct(v: number, decimals: number): string {
  return `${v.toFixed(decimals)}%`;
}
