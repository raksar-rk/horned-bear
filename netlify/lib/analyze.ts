// Rule-based debate builder. No AI: every number shown comes from a sentence or
// table row in an official document, and every claim carries a page/section citation.
import type { Citation, Debate, Evidence, Fact, InsufficientReport, Listing, MetricSpec, Period, SourceDoc, Thesis } from "../../shared/types";
import { debateIdFor } from "../../shared/types";
import type { ReadDoc } from "./read";
import { hostOf } from "./http";

// ---------------------------------------------------------------- dates

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const monthIdx = (m: string) => MONTHS.findIndex((x) => x.startsWith(m.toLowerCase().replace(".", "").slice(0, 3)));
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const human = (isoDate: string) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${d} ${SHORT[m - 1]} ${y}`;
};

/** All calendar dates written in a text, in order. */
export function datesIn(text: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`\\b${MON_RE}\\s+(\\d{1,2}),?\\s+(\\d{4})\\b|\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON_RE},?\\s+(\\d{4})\\b`, "gi");
  for (const m of text.matchAll(re)) {
    const [mon, d, y] = m[1] ? [m[1], m[2], m[3]] : [m[5], m[4], m[6]];
    const mi = monthIdx(mon);
    const dd = Number(d), yy = Number(y);
    if (mi >= 0 && dd >= 1 && dd <= 31 && yy > 1990 && yy < 2100) out.push(iso(yy, mi, dd));
  }
  return out;
}

function isQuarterEnd(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return d === new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function addMonthsEnd(isoDate: string, months: number) {
  const [y, m] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  return dt.toISOString().slice(0, 10);
}

/** Period-end dates introduced by "quarter / three months / period ended". */
export function periodEnds(text: string): string[] {
  const out: string[] = [];
  // Numeric forms common in Indian filings: "quarter ended 30.09.2026", "30/09/2026", "30-09-2026"
  for (const m of text.matchAll(/(?:quarter|three months|period|half[- ]year|six months)\s+(?:ended|ending)\s+(?:on\s+)?([0-3]?\d)[./-]([01]?\d)[./-](20\d{2})\b/gi)) {
    const d = iso(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (Number(m[2]) >= 1 && Number(m[2]) <= 12) out.push(d);
  }
  // Ordinals with stray quote marks from PDFs: "ended 30th September 2026", "ended 30" September 2026"
  text = text.replace(/\b([0-3]?\d)(?:st|nd|rd|th)?["”’'ᵗʰ]+\s+/g, "$1 ");
  const re = new RegExp(`(?:quarter|three months|3 months|period|six months|half[- ]year)\\s+(?:ended|ending)\\s+(?:on\\s+)?((?:${MON_RE}\\s+\\d{1,2},?\\s+\\d{4})|(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MON_RE},?\\s+\\d{4}))`, "gi");
  for (const m of text.matchAll(re)) out.push(...datesIn(m[1]));
  return out.filter(isQuarterEnd);
}

function fiscalLabel(text: string): { q: number; fy: number } | null {
  const a = text.match(/\b(?:Q([1-4])\s*[-' ]?\s*FY\s*'?(\d{2,4}))\b/i);
  if (a) return { q: Number(a[1]), fy: Number(a[2].slice(-2)) };
  const a2 = text.match(/\b([1-4])Q\s*[-' ]?\s*FY\s*'?(\d{2,4})\b/i);
  if (a2) return { q: Number(a2[1]), fy: Number(a2[2].slice(-2)) };
  const b = text.match(/\b(first|second|third|fourth)\s+quarter(?:\s+of)?,?\s+(?:fiscal|FY)\s*(?:year\s*)?'?(\d{4}|\d{2})\b/i);
  if (b) return { q: ["first", "second", "third", "fourth"].indexOf(b[1].toLowerCase()) + 1, fy: Number(b[2].slice(-2)) };
  return null;
}

// ---------------------------------------------------------------- text units

interface Sent { doc: number; locator: string; text: string; ctx: string }

function sentencesOf(docs: ReadDoc[]): Sent[] {
  const out: Sent[] = [];
  docs.forEach((d, doc) =>
    d.units.forEach((u) => {
      const prev: string[] = [];
      // Re-join PDF line wraps: a line that continues in lower case belongs to the line before.
      const joined = u.text.replace(/([^.!?:;\n])\n(?=[a-z(])/g, "$1 ").replace(/-\n(?=[a-z])/g, "-");
      for (const raw of joined.split(/\n|(?<=[a-z0-9%)][.!?])\s+(?=[A-Z“"])/)) {
        const text = raw.trim();
        if (!text) continue;
        if (text.length >= 12 && text.length <= 600) out.push({ doc, locator: u.locator, text, ctx: prev.slice(-3).join(" ") });
        prev.push(text);
      }
    }),
  );
  return out;
}

export function trimQuote(text: string, focus: number, maxWords = 22): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  if (words.length <= maxWords) return words.join(" ");
  // locate the word index nearest to char offset `focus`
  let acc = 0, at = 0;
  for (let i = 0; i < words.length; i++) { if (acc >= focus) { at = i; break; } acc += words[i].length + 1; at = i; }
  const start = Math.max(0, Math.min(at - 6, words.length - maxWords));
  return (start > 0 ? "…" : "") + words.slice(start, start + maxWords).join(" ") + (start + maxWords < words.length ? "…" : "");
}

// ---------------------------------------------------------------- metrics

interface MetricDef { key: MetricSpec["key"]; label: string; re: RegExp; min: number; max: number }
const METRICS: Record<MetricSpec["key"], MetricDef> = {
  nim: { key: "nim", label: "Net interest margin", re: /\b(net interest margin|NIM)\b/i, min: 0.3, max: 15 },
  operating_margin: { key: "operating_margin", label: "Operating margin", re: /\boperating (?:profit )?margins?\b/i, min: -60, max: 95 },
  ebit_margin: { key: "ebit_margin", label: "EBIT margin", re: /\bEBIT margins?\b/i, min: -60, max: 95 },
  ebitda_margin: { key: "ebitda_margin", label: "EBITDA margin", re: /\bEBITDA margins?\b/i, min: -60, max: 95 },
  gross_margin: { key: "gross_margin", label: "Gross margin", re: /\bgross margins?\b/i, min: -60, max: 99 },
  calc_operating_margin: { key: "calc_operating_margin", label: "Operating margin (calculated)", re: /$^/, min: -100, max: 100 },
};
const ORDER: Record<Debate["sector"], MetricSpec["key"][]> = {
  bank: ["nim", "operating_margin"],
  it_services: ["operating_margin", "ebit_margin", "ebitda_margin", "gross_margin"],
  general: ["operating_margin", "ebitda_margin", "ebit_margin", "gross_margin"],
};
const WHY: Record<MetricSpec["key"], string> = {
  nim: "Banks report net interest margin every quarter, and it captures the core spread between what they earn on loans and pay on deposits.",
  operating_margin: "Operating margin is reported every quarter in the earnings release and shows whether costs are growing faster or slower than revenue.",
  ebit_margin: "EBIT margin is the company's own headline profitability measure in its quarterly release.",
  ebitda_margin: "EBITDA margin is the company's own headline profitability measure in its quarterly release.",
  gross_margin: "Gross margin is reported each quarter and isolates pricing and direct costs.",
  calc_operating_margin: "Operating income and revenue are reported every quarter, so the margin can be calculated the same way each time.",
};

/** Lower-case a label for mid-sentence use without breaking acronyms ("EBITDA margin" stays). */
export const lc = (label: string) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);
const unitWord = (c: { unit: string; amount: number }) => c.unit === "bps" ? (c.amount === 1 ? "basis point" : "basis points") : c.amount <= 1 ? "percentage point" : "percentage points";
const NOT_QUARTER = /\b(H1|H2|first half|second half|half[- ]year|six months|nine months|9M|9 months|full[- ]year|FY\s?\d{2,4}(?!\s*Q)|annual|for the year|year ended|twelve months|LTM|TTM)\b/i;
const CHANGE_WORD = /\b(up|down|by|increase[ds]?|decrease[ds]?|expan\w*|contract\w*|improv\w*|declin\w*|grew|growth|change|higher|lower|rose|fell|impact|headwind|tailwind|benefit)\b\s*$/i;

interface Mention { value: number; decimals: number; s: Sent; weight: number; offset: number }

/** Headline numbers live on the first pages; segment detail comes later. */
function pageWeight(locator: string): number {
  const m = locator.match(/^p\. (\d+)/);
  if (!m) return 1;
  const n = Number(m[1]);
  return n <= 2 ? 1.6 : n <= 5 ? 1 : 0.55;
}
const COMMON_CAPS = new Set(["EBITDA", "EBIT", "PAT", "PBT", "NII", "NIM", "YOY", "QOQ", "INR", "USD", "CC", "FY", "IFRS", "GAAP", "IND", "AS", "CEO", "CFO", "MD", "TCV", "LTM", "EPS", "CASA", "CRORE", "BPS", "NPA", "GNPA", "NNPA", "AI", "US", "UK", "EU", "Q1", "Q2", "Q3", "Q4", "H1", "H2", "LTD", "THE", "AND", "OF", "FOR"]);
/** A line that names a subsidiary or segment (e.g. "RRVL EBITDA margin at 7.8%") describes part of the company. */
export function segmentScore(text: string, companyName: string, symbol: string): number {
  const words = companyName.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  // The company's own initials ("RIL", "TCS", "HUL") are not a segment.
  const initials = [words.map((w) => w[0]).join(""), words.filter((w) => !/^(LIMITED|LTD|INC|PLC|CORP|CORPORATION|COMPANY|OF|THE|AND)$/.test(w)).map((w) => w[0]).join("")];
  const own = new Set([...words, ...initials, symbol.toUpperCase()]);
  const caps = (text.match(/\b[A-Z][A-Z0-9&]{1,6}\b/g) || []).filter((w) => !COMMON_CAPS.has(w) && !own.has(w) && !/\d/.test(w));
  const segWords = /\b(segment|subsidiary|division|vertical|business unit|retail business|digital services|o2c|oil to chemicals|in the [a-z ]+ business)\b/i.test(text);
  return caps.length || segWords ? 0.35 : 1;
}
interface Change { amount: number; unit: string; dir: "up" | "down"; basis: "QoQ" | "YoY"; s: Sent; offset: number }

function metricMentions(sents: Sent[], def: MetricDef, docWeight: (i: number) => number, who: { name: string; symbol: string } = { name: "", symbol: "" }) {
  const values: Mention[] = [];
  const changes: Change[] = [];
  const guidance: { lo: number; hi: number; s: Sent; offset: number }[] = [];
  const rows: { nums: number[]; decimals: number; s: Sent }[] = [];
  for (const s of sents) {
    const m = def.re.exec(s.text);
    if (!m) continue;
    const after = s.text.slice(m.index + m[0].length, m.index + m[0].length + 200);
    const base = m.index + m[0].length;
    // ranges → guidance
    const range = after.match(/(-?\d{1,2}(?:\.\d{1,2})?)\s?%?\s?(?:-|–|—|to)\s?(-?\d{1,2}(?:\.\d{1,2})?)\s?%/);
    if (range && /guid|outlook|expect|target|range/i.test(s.text + " " + s.ctx)) {
      const lo = Number(range[1]), hi = Number(range[2]);
      if (lo < hi && lo >= def.min && hi <= def.max) guidance.push({ lo, hi, s, offset: base + (range.index ?? 0) });
    }
    // change statements
    const ch = after.slice(0, 140).match(/\b(up|down|increase[ds]?|decrease[ds]?|expan\w*|contract\w*|improv\w*|declin\w*|lower|higher|rose|fell)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s*(bps\b|basis points\b|percentage points?\b|pp\b|%)([^.;]{0,60})/i);
    if (ch && segmentScore(s.text, who.name, who.symbol) === 1) {
      const tail = (ch[4] || "") + " " + s.text;
      const basis = /\b(QoQ|q-o-q|sequential\w*|quarter[- ]on[- ]quarter|previous quarter|prior quarter|preceding quarter|last quarter|linked quarter)\b/i.test(tail) ? "QoQ"
        : /\b(YoY|y-o-y|year[- ]on[- ]year|year[- ]over[- ]year|same (quarter|period) (of |last )?(the )?(previous|last|prior) year)\b/i.test(tail) ? "YoY" : null;
      const dir = /^(up|increase|expan|improv|higher|rose)/i.test(ch[1]) ? "up" : "down";
      if (basis) changes.push({ amount: Number(ch[2]), unit: /bps|basis/i.test(ch[3]) ? "bps" : "pp", dir, basis, s, offset: base + (ch.index ?? 0) });
    }
    // headline value: "<label> ... (was|at|of|stood at|to) 21.0%"
    for (const pm of after.matchAll(/(-?\d{1,2}(?:\.\d{1,3})?)\s?%/g)) {
      const before = after.slice(0, pm.index);
      if (before.length > 70) break;
      if (CHANGE_WORD.test(before) && !/\bto\s*$/i.test(before)) continue;
      if (/(-|–|to)\s*$/.test(before) && /\d\s?%?\s*(-|–|to)\s*$/.test(before)) continue; // tail of a range
      const nextChars = after.slice((pm.index ?? 0) + pm[0].length, (pm.index ?? 0) + pm[0].length + 4);
      if (/^\s?(-|–|to)\s?\d/.test(nextChars)) break; // head of a range
      const v = Number(pm[1]);
      if (v < def.min || v > def.max) continue;
      let w = docWeight(s.doc) * pageWeight(s.locator) * segmentScore(s.text, who.name, who.symbol);
      if (NOT_QUARTER.test(s.text)) w *= 0.25;
      if (/\b(was|at|of|stood|came in|reported|delivered|stable|to)\b/i.test(before)) w *= 1.5;
      values.push({ value: v, decimals: (pm[1].split(".")[1] || "").length, s, weight: w, offset: base + (pm.index ?? 0) });
      break;
    }
    // table rows: label followed by 2+ bare numbers
    // Table rows: "EBITDA margin (%) 17.2 15.9 17.8" or "Operating margin % 21.0 21.1 21.0".
    const rowHead = after.match(/^\s*(?:\(\s*%\s*\)|%|\(in %\))?\s*((?:-?\d{1,2}\.\d{1,2}\s*%?\s*(?:\||\s)\s*){2,})/);
    if (rowHead) {
      const nums = [...rowHead[1].matchAll(/-?\d{1,2}\.\d{1,2}/g)].map((x) => x[0]);
      if (nums.length >= 2 && nums.every((n) => +n >= def.min && +n <= def.max)) {
        rows.push({ nums: nums.map(Number), decimals: (nums[0].split(".")[1] || "").length, s });
        // Table headers usually also carry half-year/full-year columns, so only the row itself is checked.
        const w = docWeight(s.doc) * pageWeight(s.locator) * segmentScore(s.text, who.name, who.symbol) * 1.2;
        values.push({ value: Number(nums[0]), decimals: (nums[0].split(".")[1] || "").length, s, weight: w, offset: base });
      }
    }
  }
  return { values, changes, guidance, rows };
}

// ---------------------------------------------------------------- argument lexicon

interface Group { id: string; side: "bull" | "bear"; headline: string; why: string; re: RegExp; sectors?: Debate["sector"][] }
const GROUPS: Group[] = [
  { id: "efficiency", side: "bull", headline: "Cost and efficiency programmes", why: "Cost programmes that are already running tend to keep lowering costs as a share of revenue in the next quarter.", re: /\b(cost (and operational )?efficienc\w*|cost optimi[sz]ation|operational efficienc\w*|productivity (gains|initiatives|improvement)|cost[- ]saving|operating leverage)\b/i },
  { id: "utilization", side: "bull", headline: "Higher utilization", why: "When more of the workforce is on billable work, revenue rises faster than salary costs.", re: /\butili[sz]ation\b[^.]{0,60}\b(improv\w*|increas\w*|rose|up|higher|expan\w*)|\b(improv\w*|increas\w*|higher)\b[^.]{0,30}\butili[sz]ation\b/i, sectors: ["it_services", "general"] },
  { id: "currency", side: "bull", headline: "Currency tailwind", why: "For exporters, a weaker home currency lifts reported revenue without lifting local costs.", re: /\b(currency (tailwind|benefit|movement[s]? helped)|(rupee|INR) depreciation|depreciation of the (rupee|INR)|favou?rable (currency|exchange))\b/i },
  { id: "deals", side: "bull", headline: "Strong order book", why: "Large contract wins fill capacity and support pricing in the following quarters.", re: /\b(large deal|deal wins?|TCV|total contract value|order (book|intake|inflow)|bookings? (grew|rose|increased|of))\b/i },
  { id: "growth", side: "bull", headline: "Revenue momentum", why: "Revenue growth spreads fixed costs over a larger base, which usually supports margin.", re: /\b(revenues?|net sales|total income|top[- ]line)\b[^.]{0,40}(\b(grew|growth of|increased|rose|up)\b|↑)[^.]{0,30}\d/i, sectors: ["it_services", "general"] },
  { id: "nii", side: "bull", headline: "Interest income momentum", why: "Growing net interest income shows the loan book is earning more, which supports the margin if funding costs stay in check.", re: /\b(net interest income|NII|advances|loan book|loans|AUM)\b[^.]{0,40}(\b(grew|growth of|increased|rose|up)\b|↑)[^.]{0,30}\d/i, sectors: ["bank"] },
  { id: "deposit_mix", side: "bear", headline: "Costlier deposit mix", why: "When time deposits grow faster than current and savings accounts, the bank pays more for each rupee of funding.", re: /\btime deposits?\b[^.\n]{0,40}(\b(grew|growth|increased|rose|up)\b|↑)[^.\n]{0,30}\d|\bFCNR\b[^.]{0,60}\b(headwind|cost)/i, sectors: ["bank"] },
  { id: "pricing", side: "bull", headline: "Pricing power", why: "Better pricing drops almost entirely to profit.", re: /\b(price increases?|pricing (improv\w*|gains?|actions?)|realisation[s]? improved|realization[s]? improved|better realization)\b/i },
  { id: "funding", side: "bull", headline: "Cheaper funding", why: "A lower cost of funds widens the spread between loan yields and deposit costs.", re: /\bcost of (funds|deposits)\b[^.]{0,40}\b(declin\w*|lower|fell|reduc\w*|eas\w*)\b/i, sectors: ["bank"] },
  { id: "casa", side: "bull", headline: "More low-cost deposits", why: "A higher share of current and savings deposits lowers the bank's average funding cost.", re: /\bCASA\b[^.]{0,20}\b(improv\w*|increas\w*|rose|higher)\b/i, sectors: ["bank"] },
  { id: "margin_up", side: "bull", headline: "Margin already expanding", why: "A margin that is already rising suggests the drivers behind it are still at work.", re: /\bmargins?\b[^.]{0,40}\b(expan\w*|improv\w*|increas\w*|rose)\b/i },

  { id: "wages", side: "bear", headline: "Pay rises", why: "Pay is the largest cost for most services businesses, and a pay rise squeezes margin in the quarter it takes effect.", re: /\b(wage|salary|salaries|compensation|pay)\b[^.]{0,25}\b(hikes?|increases?|revisions?|raises?|increments?)\b/i },
  { id: "seasonal", side: "bear", headline: "Seasonal weakness", why: "Fewer working days and furloughs cut billable revenue while most costs stay fixed.", re: /\b(furloughs?|seasonal(ly)? (weak\w*|soft\w*)|fewer (working|billing) days|holiday season)\b/i },
  { id: "headwind", side: "bear", headline: "Management-flagged headwinds", why: "When management itself names headwinds, the next quarter starts with a known drag.", re: /\b(headwinds?|pressure on margins?|margin pressure)\b/i },
  { id: "acquisition", side: "bear", headline: "Acquisition dilution", why: "Newly acquired businesses often run at lower margins and bring integration costs.", re: /\bacquisitions?\b[^.]{0,60}\b(dilut\w*|impact|integration costs?|amorti[sz]ation)\b/i },
  { id: "guidance_cut", side: "bear", headline: "Weaker outlook", why: "A cut in guidance means management sees less revenue to spread costs over.", re: /\b(guidance|outlook)\b[^.]{0,50}\b(revis\w* (down|lower)|lower(ed)?|cut|reduc\w*|narrow\w*)\b|\b(lowered|cut|reduced) (its |the )?(guidance|outlook)\b/i },
  { id: "pricing_pressure", side: "bear", headline: "Pricing pressure", why: "Lower prices or pass-through discounts cut margin directly.", re: /\b(pricing pressure|price (cuts?|reductions?)|productivity pass[- ]?through|discounts? (?:to|for|on) (?:clients|customers|pricing)|lower realization|realization declin\w*)\b/i },
  { id: "demand", side: "bear", headline: "Softer demand", why: "Weaker demand leaves capacity idle and reduces bargaining power.", re: /\b(soft(er|ness)|weak(er|ness)|slow(er|down)|uncertain(ty)?|volatil\w*|cautious)\b[^.]{0,40}\b(demand|spending|environment|clients?|macro)\b/i },
  { id: "rates", side: "bear", headline: "Falling interest rates", why: "Rate cuts reprice loans faster than deposits, which compresses interest margin.", re: /\b(rate cuts?|repo rate\b[^.]{0,30}\b(cut|reduc\w*|lower\w*)|policy rate\b[^.]{0,30}\b(cut|reduc\w*)|yields?\b[^.]{0,30}\b(declin\w*|fell|lower))\b/i, sectors: ["bank"] },
  { id: "funding_cost", side: "bear", headline: "Costlier deposits", why: "Rising deposit costs narrow the spread the bank earns.", re: /\bcost of (funds|deposits)\b[^.]{0,40}\b(rose|increas\w*|higher|elevated)\b/i, sectors: ["bank"] },
  { id: "credit", side: "bear", headline: "Credit costs", why: "Higher provisions and slippages eat into earnings and can force a shift towards lower-yield lending.", re: /\b(slippages?|provisions?\b[^.]{0,30}\b(rose|increas\w*|higher)|credit cost[s]?\b[^.]{0,30}\b(rose|increas\w*|higher)|stress(ed)? (assets|book))\b/i, sectors: ["bank"] },
  { id: "bottomed", side: "bull", headline: "Management says the margin has bottomed", why: "When management says the margin has hit its low point, it is telling investors it expects improvement from here.", re: /\b(at the bottom|bottomed( out)?|has troughed|trough(ed)? out|upward from the next quarter|positioned for a reversal)\b/i },
  { id: "rates_up", side: "bull", headline: "Interest rates have turned up", why: "With most loans on floating rates, a rate increase lifts loan yields quickly, while deposit costs follow later.", re: /\b(rate (hike|increase)s?|repo (rate )?(hike|increase)|bp repo increase|upward rate cycle|rates? (rose|increased|went up))\b/i, sectors: ["bank"] },
  { id: "margin_down", side: "bear", headline: "Margin already under pressure", why: "A margin that is already slipping in part of the business can pull the company figure down next period.", re: /\bmargins?\b[^.]{0,40}\b(moderat\w*|declin\w*|contract\w*|compress\w*|lower|fell|down|narrow\w*)\b|\bmargin (moderation|compression|contraction|decline)\b/i },
  { id: "cost_inflation", side: "bear", headline: "Cost inflation", why: "Rising input costs squeeze margin unless prices rise as fast.", re: /\b(input[- ]cost|cost|raw[- ]material|feedstock|energy)\b[^.]{0,15}\binflation\b|\bhigher (input|raw[- ]material|feedstock|energy|freight) costs?\b/i },
  { id: "investment", side: "bear", headline: "Heavier investment", why: "Spending on growth investments adds costs before it adds revenue.", re: /\b(invest\w*)\b[^.]{0,40}\b(sales|marketing|talent|capabilit\w*|AI|technology|brand)\b[^.]{0,40}\b(bps|basis points|impact|cost)\b/i },
];

interface Signal { group: Group; s: Sent; score: number; offset: number }

function findSignals(sents: Sent[], sector: Debate["sector"], docWeight: (i: number) => number): Signal[] {
  const out: Signal[] = [];
  for (const s of sents) {
    if ((s.text.match(/\d/g) || []).length > s.text.length * 0.35) continue; // number dumps / tables
    // Questions (usually from analysts on a call) are not disclosures.
    if (/\?\s*$/.test(s.text)) continue;
    // Chart labels and table headings ("Operating expenses Cost efficiency") are not statements.
    if ((s.text.match(/\b[a-z]{3,}\b/g) || []).length < 3 || s.text.split(/\s+/).length < 6) continue;
    if (/forward[- ]looking statements?|safe harbo/i.test(s.text)) continue;
    // Risk-factor boilerplate ("could adversely affect…") is not a disclosure about this period.
    if (/\b(could|may|might)\b/i.test(s.text) && /\b(adversely|harm|risks?|uncertaint\w*)\b/i.test(s.text)) continue;
    for (const g of GROUPS) {
      if (g.sectors && !g.sectors.includes(sector)) continue;
      const m = g.re.exec(s.text);
      if (!m) continue;
      let score = 1 + docWeight(s.doc);
      if (/\d/.test(s.text)) score += 1.5;
      if (/\b(bps|basis points|%)\b|%/.test(s.text)) score += 1;
      if (/\bmargin/i.test(s.text)) score += 1.5;
      if (/\b(next quarter|coming quarter|Q[1-4]|H2|second half|going forward|outlook|expect)\b/i.test(s.text)) score += 1;
      if (s.text.length > 320) score -= 1;
      out.push({ group: g, s, score, offset: m.index });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- main

export interface AnalyzeInput { listing: Listing; docs: ReadDoc[]; today: string; minPeriodEnd?: string; exactPeriodEnd?: string }
export interface AnalyzeOk {
  kind: "debate";
  debate: Debate;
  /** sentence pool, for the optional AI writer */
  pool: { id: string; side: "bull" | "bear"; headline: string; quote: string; citation: Citation }[];
}
export type AnalyzeResult = AnalyzeOk | InsufficientReport;

const DOC_WEIGHT: Record<SourceDoc["docType"], number> = {
  "Press release": 2, "Fact sheet": 2, "Investor presentation": 1.5, "Earnings call transcript": 1.2, "Regulatory filing": 1.2, "Financial statements": 1, Other: 0.6,
};

function shortName(name: string) {
  return name.replace(/\s*\(ADS\)\s*/, "").replace(/,?\s+(Limited|Ltd\.?|Inc\.?|Incorporated|plc|PLC|Corporation|Corp\.?|Company|Co\.)$/i, "").trim();
}

export function analyze(input: AnalyzeInput): AnalyzeResult {
  const { listing, today } = input;
  const found: string[] = [];
  const missing: string[] = [];
  const report = (sources: SourceDoc[]): InsufficientReport => ({ kind: "insufficient", company: listing, checkedAt: new Date().toISOString(), sources, found, missing });

  const officialDocs = input.docs.filter((d) => d.official && d.units.length);
  if (!officialDocs.length) {
    missing.push("No official document (company site, press wire, exchange or regulator) could be opened.");
    return report([]);
  }

  // 1. Reporting period: the latest quarter-end named as "quarter/period ended …".
  const perDoc = officialDocs.map((d) => {
    const head = d.units.slice(0, 4).map((u) => u.text).join("\n");
    const ends = periodEnds(head).filter((e) => e <= today);
    return { latest: ends.sort().at(-1), fiscal: fiscalLabel(head), half: /\bsix months ended|half[- ]year(ly)? (report|results)\b/i.test(head) && !/\b(three months|quarter) ended\b/i.test(head) };
  });
  let periodEnd = input.exactPeriodEnd ?? perDoc.map((p) => p.latest).filter(Boolean).sort().at(-1);
  if (!periodEnd) {
    missing.push("Could not tell which reporting period the documents cover (no \"quarter ended …\" date found).");
    return report(toSources(officialDocs, today));
  }
  if (input.minPeriodEnd && periodEnd < input.minPeriodEnd) {
    missing.push(`The newest document found covers the period ended ${human(periodEnd)}, not a later one.`);
    return report(toSources(officialDocs, today));
  }
  const keep = officialDocs.filter((d, i) => perDoc[i].latest === periodEnd || (!perDoc[i].latest && docDate(d, periodEnd!, today) !== undefined));
  const docs = keep.length ? keep : officialDocs;
  const sources = toSources(docs, today, periodEnd);
  found.push(`Reporting period: ${docs.length} document(s) for the period ended ${human(periodEnd)}.`);

  const fiscal = perDoc.find((p) => p.latest === periodEnd && p.fiscal)?.fiscal ?? null;
  const half = perDoc.find((p) => p.latest === periodEnd)?.half ?? false;
  const reportingPeriod: Period = { endDate: periodEnd, label: fiscal ? `Q${fiscal.q} FY${String(fiscal.fy).padStart(2, "0")}` : `${half ? "Half-year" : "Quarter"} ended ${human(periodEnd)}` };
  const nextEnd = addMonthsEnd(periodEnd, half ? 6 : 3);
  const nextPeriod: Period = {
    endDate: nextEnd,
    label: fiscal ? (fiscal.q === 4 ? `Q1 FY${String((fiscal.fy + 1) % 100).padStart(2, "0")}` : `Q${fiscal.q + 1} FY${String(fiscal.fy).padStart(2, "0")}`) : `${half ? "Half-year" : "Quarter"} ending ${human(nextEnd)}`,
  };

  // 2. Sector and metric.
  const allText = docs.flatMap((d) => d.units.map((u) => u.text)).join("\n");
  const nimCount = (allText.match(/net interest margin|\bNIM\b/gi) || []).length;
  const sector: Debate["sector"] = /\bbank\b/i.test(listing.name) || nimCount >= 2 ? "bank"
    : /constant currency/i.test(allText) && /utili[sz]ation|attrition/i.test(allText) ? "it_services" : "general";
  const sents = sentencesOf(docs);
  const docWeight = (i: number) => DOC_WEIGHT[docs[i].docType];

  // Pick the measure the company itself features most prominently (sector order breaks near-ties).
  let chosen: { def: MetricDef; mm: ReturnType<typeof metricMentions>; baseline: Mention } | null = null;
  let chosenScore = 0;
  ORDER[sector].forEach((key, idx) => {
    const def = METRICS[key];
    const mm = metricMentions(sents, def, docWeight, { name: listing.name, symbol: listing.symbol });
    if (!mm.values.length) return;
    const tally = new Map<string, { w: number; best: Mention }>();
    for (const v of mm.values) {
      const k = v.value.toFixed(Math.max(v.decimals, 1));
      const t = tally.get(k) ?? { w: 0, best: v };
      t.w += v.weight;
      if (v.weight > t.best.weight) t.best = v;
      tally.set(k, t);
    }
    const best = [...tally.values()].sort((a, b) => b.w - a.w)[0];
    if (best.w < 1) return;
    const score = best.w * (1 + 0.15 * (ORDER[sector].length - idx));
    if (score > chosenScore) { chosen = { def, mm, baseline: best.best }; chosenScore = score; }
  });
  const calc = chosenScore < 4 ? calculatedMargin(docs, periodEnd) : null;
  if (!chosen && !calc) {
    missing.push(`No consistently reported margin measure found (looked for: ${ORDER[sector].map((k) => METRICS[k].label).join(", ")}, or operating income and revenue to calculate one).`);
    return report(sources);
  }
  const cite = (s: Sent, offset: number, maxWords = 22): Citation => ({ sourceId: sources[s.doc].id, locator: s.locator, quote: trimQuote(s.text, offset, maxWords) });
  const facts: Fact[] = [];
  let def: MetricDef;
  let baseValue: number;
  let decimals: number;
  let why: string;
  let trend: { up: boolean; text: string; citations: Citation[] } | null = null;
  let guide: { lo: number; hi: number; s: Sent; offset: number } | undefined;
  const fmtM = (n: number) => n.toLocaleString("en-US");

  if (calc) {
    def = { key: "calc_operating_margin", label: "Operating margin (calculated)", re: /$^/, min: -100, max: 100 };
    baseValue = calc.cur;
    decimals = 1;
    why = `${shortName(listing.name)} reports operating income and revenue every quarter but does not print a margin percentage, so the margin is calculated from those two lines: operating income ÷ revenue.`;
    const src = sources[calc.doc].id;
    facts.push({ text: `In the ${reportingPeriod.label.toLowerCase().startsWith("q") ? reportingPeriod.label : reportingPeriod.label.toLowerCase()} income statement, operating income was ${fmtM(calc.opi[0])} on revenue of ${fmtM(calc.rev[0])}, an operating margin of ${calc.cur.toFixed(1)}% (calculated; amounts in the statement's own units).`, citations: [{ sourceId: src, locator: calc.locator, quote: calc.opiQuote }, { sourceId: src, locator: calc.locator, quote: calc.revQuote }] });
    facts.push({ text: `For ${calc.compareLabel}, the same statement shows ${fmtM(calc.opi[1])} on ${fmtM(calc.rev[1])}, or ${calc.prev.toFixed(1)}% (calculated).`, citations: [{ sourceId: src, locator: calc.locator }] });
    found.push(`Operating margin calculated from the income statement: ${calc.cur.toFixed(1)}% (vs ${calc.prev.toFixed(1)}% for ${calc.compareLabel}).`);
    if (calc.cur !== calc.prev) trend = { up: calc.cur > calc.prev, text: `The calculated margin went from ${calc.prev.toFixed(1)}% (${calc.compareLabel}) to ${calc.cur.toFixed(1)}%.`, citations: [{ sourceId: src, locator: calc.locator }] };
  } else {
    const { def: d0, mm, baseline } = chosen as unknown as { def: MetricDef; mm: ReturnType<typeof metricMentions>; baseline: Mention };
    def = d0;
    baseValue = baseline.value;
    decimals = Math.max(1, baseline.decimals);
    why = WHY[def.key];
    const bS = `${baseValue.toFixed(decimals)}%`;
    found.push(`${def.label} for ${reportingPeriod.label}: ${bS}.`);
    facts.push({ text: `${def.label} for ${reportingPeriod.label} was ${bS}.`, citations: [cite(baseline.s, baseline.offset)] });
    const qoq = mm.changes.find((c) => c.basis === "QoQ");
    const yoy = mm.changes.find((c) => c.basis === "YoY");
    let priorValue: { v: number; date: string; s: Sent } | null = null;
    for (const r of mm.rows) {
      if (Math.abs(r.nums[0] - baseValue) > 1e-9) continue;
      const unitText = docs[r.s.doc].units.find((u) => u.locator === r.s.locator)?.text ?? "";
      const ds = [...new Set(datesIn(unitText).filter(isQuarterEnd))];
      const prevQ = addMonthsEnd(periodEnd, -3);
      if (ds[0] === periodEnd && ds.length >= 2) {
        const idx = ds.indexOf(prevQ);
        if (idx > 0 && idx < r.nums.length) { priorValue = { v: r.nums[idx], date: prevQ, s: r.s }; break; }
      }
      if (fiscal) {
        const labels = [...unitText.slice(0, unitText.indexOf(r.s.text) > 0 ? unitText.indexOf(r.s.text) : undefined)
          .matchAll(/\b(?:([1-4])Q|Q([1-4]))\s*[-' ]?\s*FY\s*'?(\d{2})\b/gi)].map((m) => `${m[1] ?? m[2]}-${m[3]}`);
        const cols = labels.slice(-Math.max(r.nums.length + 3, 6)).filter((x, i, a) => a.indexOf(x) === i);
        const cur = `${fiscal.q}-${String(fiscal.fy).padStart(2, "0")}`;
        const prev = fiscal.q === 1 ? `4-${String(fiscal.fy - 1).padStart(2, "0")}` : `${fiscal.q - 1}-${String(fiscal.fy).padStart(2, "0")}`;
        const ci = cols.indexOf(cur), pi = cols.indexOf(prev);
        if (ci >= 0 && pi > ci && pi - ci < r.nums.length) { priorValue = { v: r.nums[pi - ci], date: prevQ, s: r.s }; break; }
      }
    }
    if (qoq) {
      facts.push({ text: `The company reports ${lc(def.label)} ${qoq.dir} ${qoq.amount} ${unitWord(qoq)} quarter-on-quarter.`, citations: [cite(qoq.s, qoq.offset)] });
      found.push(`Quarter-on-quarter change disclosed: ${qoq.dir} ${qoq.amount} ${qoq.unit}.`);
      trend = { up: qoq.dir === "up", text: `${def.label} moved ${qoq.dir} ${qoq.amount} ${unitWord(qoq)} last quarter. This side argues the same forces carry into the next one.`, citations: [cite(qoq.s, qoq.offset)] };
    } else if (priorValue) {
      facts.push({ text: `The same table shows ${lc(def.label)} of ${priorValue.v.toFixed(decimals)}% for the previous quarter, ended ${human(priorValue.date)}.`, citations: [{ sourceId: sources[priorValue.s.doc].id, locator: priorValue.s.locator, quote: trimQuote(priorValue.s.text, 0, 18) }] });
      found.push(`Previous-quarter value from table: ${priorValue.v}%.`);
      if (priorValue.v !== baseValue) trend = { up: baseValue > priorValue.v, text: `${def.label} went from ${priorValue.v.toFixed(decimals)}% to ${bS} in the latest quarter.`, citations: [{ sourceId: sources[priorValue.s.doc].id, locator: priorValue.s.locator }] };
    } else if (yoy) {
      facts.push({ text: `The company reports ${lc(def.label)} ${yoy.dir} ${yoy.amount} ${unitWord(yoy)} year-on-year.`, citations: [cite(yoy.s, yoy.offset)] });
      found.push(`Year-on-year change disclosed: ${yoy.dir} ${yoy.amount} ${yoy.unit}.`);
    } else missing.push(`A comparison point for ${lc(def.label)} (previous quarter or same quarter last year).`);
    guide = mm.guidance[0];
    if (guide) {
      facts.push({ text: `The company's stated ${lc(def.label)} guidance range is ${guide.lo}%–${guide.hi}%.`, citations: [cite(guide.s, guide.offset)] });
      found.push(`Guidance range: ${guide.lo}%–${guide.hi}%.`);
    }
  }
  const bStr = `${baseValue.toFixed(decimals)}%`;

  const signals = findSignals(sents, sector, docWeight);
  // Fill remaining agreed facts with other disclosed figures (growth first), one sentence each.
  const headline = (x: Signal) => segmentScore(`${x.s.text} ${x.s.ctx}`, listing.name, listing.symbol) === 1;
  const byPage = (a: Signal, b: Signal) => pageWeight(b.s.locator) - pageWeight(a.s.locator);
  const factPool = [
    ...signals.filter((x) => (x.group.id === "growth" || x.group.id === "nii") && headline(x)).sort(byPage),
    ...signals.filter((x) => /\d/.test(x.s.text) && headline(x)).sort(byPage),
  ];
  const usedFact = new Set<string>();
  for (const f of factPool) {
    if (facts.length >= 3) break;
    if (usedFact.has(f.s.text)) continue;
    usedFact.add(f.s.text);
    const c = cite(f.s, f.offset, 24);
    facts.push({ text: `The ${docs[f.s.doc].docType.toLowerCase()} also reports: “${c.quote}”`, citations: [{ sourceId: c.sourceId, locator: c.locator }] });
  }
  if (facts.length < 3) missing.push("A third disclosed figure both sides can accept (guidance, revenue growth or similar).");

  // 4. Evidence pools.
  type Ev = Evidence & { group: string; score: number };
  const pools: Record<"bull" | "bear", Ev[]> = { bull: [], bear: [] };
  if (trend) {
    pools[trend.up ? "bull" : "bear"].push({
      group: trend.up ? "margin_up" : "margin_down", score: 9,
      headline: trend.up ? "Margin is already moving up" : "Margin is already moving down",
      text: trend.text, citations: trend.citations,
    });
  }
  if (guide) {
    const mid = (guide.lo + guide.hi) / 2;
    if (mid - baseValue >= 0.25)
      pools.bull.push({ group: "guidance_room", score: 8, headline: "Guidance leaves room to rise", text: `The guided range of ${guide.lo}%–${guide.hi}% has a midpoint of ${mid.toFixed(2)}%, above the latest ${bStr}.`, citations: [cite(guide.s, guide.offset)] });
    else if (baseValue - mid >= 0.25)
      pools.bear.push({ group: "guidance_cap", score: 8, headline: "Already above the guided midpoint", text: `The latest ${bStr} is above the ${mid.toFixed(2)}% midpoint of the ${guide.lo}%–${guide.hi}% range management expects, so a move back towards the midpoint fits the company's own outlook.`, citations: [cite(guide.s, guide.offset)] });
  }
  const usedSent = new Set<string>([...usedFact].map((t) => t));
  for (const sig of signals) {
    const side = sig.group.side;
    const key = `${sig.s.doc}|${sig.s.text}`;
    if (usedSent.has(key) || usedSent.has(sig.s.text)) continue;
    if (pools[side].some((e) => e.group === sig.group.id)) continue;
    usedSent.add(key);
    pools[side].push({ group: sig.group.id, score: sig.score, headline: sig.group.headline, text: sig.group.why, citations: [cite(sig.s, sig.offset, 24)] });
  }
  for (const side of ["bull", "bear"] as const) pools[side].sort((a, b) => b.score - a.score);
  found.push(`Supporting disclosures: ${pools.bull.length} for Bull, ${pools.bear.length} for Bear.`);
  if (pools.bull.length < 2) missing.push("At least two disclosed points that support a rising margin (Bull).");
  if (pools.bear.length < 2) missing.push("At least two disclosed points that support a falling margin (Bear).");
  if (facts.length < 3 || pools.bull.length < 2 || pools.bear.length < 2) return report(sources);

  // 5. Theses and rebuttals.
  const name = shortName(listing.name);
  const nextDesc = fiscal ? `${nextPeriod.label} (${half ? "half-year" : "quarter"} ending ${human(nextEnd)})` : `the ${half ? "half-year" : "quarter"} ending ${human(nextEnd)}`;
  const nextShort = fiscal ? nextPeriod.label : `the ${half ? "half-year" : "quarter"} ending ${human(nextEnd)}`;
  const strip = (e: Ev): Evidence => ({ headline: e.headline, text: e.text, citations: e.citations });
  const rebut = (me: Ev[], them: Ev[], side: "bull" | "bear") => {
    const target = them[0];
    const counter = me[2] ?? me[1];
    return {
      against: target.headline.toLowerCase(),
      text: side === "bull"
        ? `Bear's strongest point is “${target.headline}”. But the same documents also show ${counter.headline.toLowerCase()} (quoted below), so that pressure alone does not settle which way ${lc(def.label)} moves next.`
        : `Bull's strongest point is “${target.headline}”. But the same documents also show ${counter.headline.toLowerCase()} (quoted below), and within a single period that drag can outweigh it.`,
      citations: counter.citations,
    };
  };
  const bull: Thesis = {
    side: "bull",
    prediction: `${def.label} comes in above ${bStr} for ${nextShort}: the tailwinds below outweigh the drags.`,
    target: `> ${bStr}`,
    evidence: [strip(pools.bull[0]), strip(pools.bull[1])],
    rebuttal: rebut(pools.bull, pools.bear, "bull"),
  };
  const bear: Thesis = {
    side: "bear",
    prediction: `${def.label} comes in below ${bStr} for ${nextShort}: the drags below outweigh the tailwinds.`,
    target: `< ${bStr}`,
    evidence: [strip(pools.bear[0]), strip(pools.bear[1])],
    rebuttal: rebut(pools.bear, pools.bull, "bear"),
  };

  const infoCutoff = sources.map((s) => s.publishedDate).filter(Boolean).sort().at(-1) ?? today;
  const debate: Debate = {
    id: debateIdFor(listing, periodEnd),
    schema: 1,
    createdAt: new Date().toISOString(),
    debateDate: today,
    infoCutoff,
    company: listing,
    sector,
    reportingPeriod,
    nextPeriod,
    question: def.key === "calc_operating_margin"
      ? `Will ${name}'s operating margin (operating income ÷ revenue) be above ${bStr} for ${nextDesc}?`
      : `Will ${name} report ${/^[aeiou]/i.test(def.label) ? "an" : "a"} ${lc(def.label)} above ${bStr} for ${nextDesc}?`,
    settlementRule: def.key === "calc_operating_margin"
      ? `Calculate operating income ÷ revenue from ${name}'s ${nextPeriod.label} income statement, to 1 decimal place, and compare with ${bStr}. Higher → Bull. Lower → Bear. Exactly ${bStr} → Draw.`
      : `Compare the ${lc(def.label)} ${name} reports for ${nextPeriod.label} with ${bStr}, at ${decimals} decimal place${decimals > 1 ? "s" : ""}. Higher → Bull. Lower → Bear. Exactly ${bStr} → Draw.`,
    metric: { key: def.key, label: def.label, unit: "%", baseline: baseValue, decimals, why },
    facts: facts.slice(0, 3),
    bull,
    bear,
    sources,
    generation: {
      mode: "rule-based",
      notes: [
        "Written by rules, not AI. Facts and quotes are taken word-for-word from the cited documents. The reasoning after each quote is a standard template for that kind of disclosure.",
        `Both sides use only the ${sources.length} document(s) listed, published by ${human(infoCutoff)}.`,
      ],
    },
  };
  const pool = (["bull", "bear"] as const).flatMap((side) =>
    pools[side].slice(0, 6).map((e, i) => ({ id: `${side[0].toUpperCase()}${i + 1}`, side, headline: e.headline, quote: e.citations[0]?.quote ?? "", citation: e.citations[0] })));
  return { kind: "debate", debate, pool };
}

function docDate(d: ReadDoc, periodEnd: string, today: string): { date: string; basis: SourceDoc["publishedDateBasis"] } | undefined {
  const first = d.units.slice(0, 2).map((u) => u.text).join("\n");
  const inText = datesIn(first).filter((x) => x > periodEnd && x <= today && x <= addMonthsEnd(periodEnd, 4));
  if (inText.length) return { date: inText[0], basis: "document text" };
  // No date printed in the document: take the earliest independent evidence of when it existed.
  const ok = (x?: string) => !!x && x > periodEnd && x <= today;
  const meta = ok(d.metaDate) ? d.metaDate : undefined;
  const search = ok(d.searchDate) ? d.searchDate : undefined;
  if (meta && (!search || meta <= search)) return { date: meta, basis: "PDF metadata" };
  if (search) return { date: search, basis: d.dateBasis ?? "search index" };
  return undefined;
}

function toSources(docs: ReadDoc[], today: string, periodEnd?: string): SourceDoc[] {
  return docs.map((d, i) => {
    const dt = periodEnd ? docDate(d, periodEnd, today) : undefined;
    return {
      id: `S${i + 1}`,
      title: d.title,
      url: d.url,
      publisher: hostOf(d.url),
      docType: d.docType,
      publishedDate: dt?.date ?? d.searchDate,
      publishedDateBasis: dt?.basis ?? (d.searchDate ? d.dateBasis : undefined),
      pages: d.totalPages,
      official: d.official,
      readVia: d.readVia,
    };
  });
}

/** Used when settling: the metric value a newer document reports for an exact period. */
export function extractOutcome(docs: ReadDoc[], listing: Listing, metricKey: MetricSpec["key"], periodEnd: string, today: string) {
  const def = METRICS[metricKey];
  const officialDocs = docs.filter((d) => d.official);
  const matching = officialDocs.filter((d) => periodEnds(d.units.slice(0, 4).map((u) => u.text).join("\n")).includes(periodEnd));
  if (!matching.length) return null;
  if (metricKey === "calc_operating_margin") {
    const c = calculatedMargin(matching, periodEnd);
    if (!c) return null;
    const src = toSources([matching[c.doc]], today, periodEnd)[0];
    return { value: c.cur, decimals: 1, source: { ...src, id: "R1" }, citation: { sourceId: "R1", locator: c.locator, quote: `${c.opiQuote} ÷ ${c.revQuote}` } };
  }
  const sents = sentencesOf(matching);
  const mm = metricMentions(sents, def, (i) => DOC_WEIGHT[matching[i].docType], { name: listing.name, symbol: listing.symbol });
  const ranked = mm.values.filter((v) => !NOT_QUARTER.test(v.s.text)).sort((a, b) => b.weight - a.weight);
  const v = ranked[0];
  if (!v) return null;
  const src = toSources([matching[v.s.doc]], today, periodEnd)[0];
  return { value: v.value, decimals: v.decimals, source: { ...src, id: "R1" }, citation: { sourceId: "R1", locator: v.s.locator, quote: trimQuote(v.s.text, v.offset) } };
}


// ---------------------------------------------------------------- calculated operating margin
// Some companies (most US filers) print operating income and revenue but no margin %.
// Then margin = operating income ÷ revenue, from the same income statement, first two columns.

const NUMS2 = String.raw`((?:[\s|$]*\(?\s*-?[\d,]+(?:\.\d+)?\s*\)?){2})`;
const REV_RE = new RegExp(String.raw`(?:^|\n)[|\s]*(?:total revenues?|total net revenues?|net revenues?|revenues?|total net sales|net sales|revenue from operations)\s*[:|]?\s*\n?` + NUMS2, "i");
const OPI_RE = new RegExp(String.raw`(?:^|\n)[|\s]*(?:operating income(?: \(loss\))?|income from operations|operating profit(?: \(loss\))?)\s*[:|]?\s*\n?` + NUMS2, "i");

function twoNums(block: string): number[] {
  return [...block.matchAll(/\(?\s*(-?[\d,]+(?:\.\d+)?)\s*\)?/g)].slice(0, 2).map((m) => {
    const v = Number(m[1].replace(/,/g, ""));
    return /^\(/.test(m[0].trim()) ? -v : v;
  });
}

export interface CalcMargin { cur: number; prev: number; opi: number[]; rev: number[]; doc: number; locator: string; compareLabel: string; revQuote: string; opiQuote: string }

export function calculatedMargin(docs: ReadDoc[], periodEnd: string): CalcMargin | null {
  const year = periodEnd.slice(0, 4);
  for (let i = 0; i < docs.length; i++) {
    for (const u of docs[i].units) {
      const r = REV_RE.exec(u.text);
      if (!r) continue;
      const o = OPI_RE.exec(u.text.slice(r.index));
      if (!o || o.index > 4000) continue;
      const rev = twoNums(r[1]), opi = twoNums(o[1]);
      if (rev.length < 2 || opi.length < 2 || rev[0] < 100 || rev[1] < 100 || Math.abs(opi[0]) > rev[0]) continue;
      const head = u.text.slice(Math.max(0, r.index - 1500), r.index);
      if (!head.includes(year) && !u.text.slice(0, 600).includes(year)) continue;
      const years = [...head.matchAll(/\b(20\d{2})\b/g)].map((m) => m[1]);
      const yi = years.lastIndexOf(year);
      const compareLabel = yi >= 0 && years[yi + 1] === String(Number(year) - 1) ? "the same quarter a year earlier" : "the comparison column of the same statement";
      const clean = (x: string) => x.replace(/[|\n]+/g, " ").replace(/\s+/g, " ").trim();
      return {
        cur: Math.round((opi[0] / rev[0]) * 1000) / 10,
        prev: Math.round((opi[1] / rev[1]) * 1000) / 10,
        opi, rev, doc: i, locator: u.locator, compareLabel,
        revQuote: clean(r[0]).slice(0, 80), opiQuote: clean(o[0]).slice(0, 80),
      };
    }
  }
  return null;
}
