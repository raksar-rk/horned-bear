// Pipeline tests: run the real Netlify Function handlers against recorded-style
// provider responses (tests/mock-net.ts) and a throwaway on-disk store.
// Run: npm test
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const dir = mkdtempSync(path.join(os.tmpdir(), "bb-test-"));
process.env.BB_STORE_DIR = dir;
process.env.ALPHA_VANTAGE_API_KEY = "test";
process.env.TAVILY_API_KEY = "test";
process.env.SEC_USER_AGENT = "BullVsBear test test@example.com";

const { setFetchOverride } = await import("../netlify/lib/http");
const { mockFetch, calls } = await import("./mock-net");
setFetchOverride(mockFetch);

const search = (await import("../netlify/functions/search.mts")).default;
const start = (await import("../netlify/functions/debate-start.mts")).default;
const read = (await import("../netlify/functions/debate-read.mts")).default;
const compose = (await import("../netlify/functions/debate-compose.mts")).default;
const getD = (await import("../netlify/functions/debate-get.mts")).default;
const vote = (await import("../netlify/functions/vote.mts")).default;
const { checkResults } = await import("../netlify/lib/settle");
const { readCandidate } = await import("../netlify/lib/read");
const { store } = await import("../netlify/lib/store");
const { judge } = await import("../shared/types");
import type { DebateView, Listing, StartResponse, ComposeResponse, Debate } from "../shared/types";

const ctx = (params: Record<string, string> = {}) => ({ params, ip: "203.0.113.9" }) as never;
const post = (url: string, body: unknown) => new Request(`http://x${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const J = async <T>(r: Response | Promise<Response>) => (await (await r).json()) as T;

let passed = 0;
const results: string[] = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); passed++; results.push(`PASS  ${name}`); }
  catch (e) { results.push(`FAIL  ${name}\n      ${(e as Error).stack?.split("\n").slice(0, 3).join("\n      ")}`); }
}

async function lookup(q: string) { return J<{ listings: Listing[]; notes: string[] }>(search(new Request(`http://x/api/search?q=${encodeURIComponent(q)}`))); }

/** Same three-step flow the browser runs. */
async function generate(listing: Listing) {
  const s = await J<StartResponse>(start(post("/api/debate/start", { listing })));
  if (s.kind !== "job") return { start: s };
  const reads = [];
  for (let i = 0; i < (s.toRead ?? 0); i++) reads.push(await J(read(post("/api/debate/read", { jobId: s.jobId, index: i }))));
  const c = await J<ComposeResponse>(compose(post("/api/debate/compose", { jobId: s.jobId })));
  return { start: s, reads, compose: c };
}

async function viewOf(id: string) { return J<DebateView>(getD(new Request(`http://x/api/d/${id}`), ctx({ id }))); }

/** Every quote must appear verbatim in the cited document and page. */
async function verifyCitations(d: Debate) {
  const textBy = new Map<string, Map<string, string>>();
  for (const s of d.sources) {
    const doc = await readCandidate({ url: s.url, title: s.title, official: true, docType: s.docType, score: 0, via: "tavily" });
    textBy.set(s.id, new Map(doc.units.map((u) => [u.locator, u.text.replace(/\s+/g, " ")])));
  }
  const cites = [...d.facts.flatMap((f) => f.citations), ...[d.bull, d.bear].flatMap((t) => [...t.evidence.flatMap((e) => e.citations), ...t.rebuttal.citations])];
  assert.ok(cites.length >= 9, "expected citations on facts, evidence and rebuttals");
  for (const c of cites) {
    const page = textBy.get(c.sourceId)?.get(c.locator);
    assert.ok(page, `citation ${c.sourceId} ${c.locator} points to a real page`);
    if (c.quote) {
      const q = c.quote.replace(/^…|…$/g, "").replace(/\s+/g, " ");
      assert.ok(page!.includes(q), `quote found on ${c.sourceId} ${c.locator}: "${q}"`);
    }
  }
}

// ------------------------------------------------------------------ tests

await test("Ambiguous ticker: INFY lists NSE, BSE and NYSE with exchange and currency", async () => {
  const r = await lookup("INFY");
  const keys = r.listings.map((l) => `${l.exchange}:${l.symbol}:${l.currency}`);
  assert.ok(keys.includes("NSE:INFY:INR"), keys.join(","));
  assert.ok(keys.includes("BSE:500209:INR"), keys.join(","));
  assert.ok(keys.includes("NYSE:INFY:USD"), keys.join(","));
  assert.equal(keys.filter((k) => k.startsWith("BSE:")).length, 1, "Alpha Vantage's BSE row is merged with the curated one");
  for (const l of r.listings) assert.ok(l.name && l.exchangeName && l.country);
});

let bseDebate: Debate;
await test("Indian stock (Infosys on BSE, not in archive): live search → read PDFs → debate", async () => {
  const bse = (await lookup("INFY")).listings.find((l) => l.exchange === "BSE")!;
  const g = await generate(bse);
  assert.equal(g.start.kind, "job");
  assert.ok((g.start.candidates ?? []).every((c) => c.official), "only official documents used");
  assert.ok(!(g.start.candidates ?? []).some((c) => c.url.includes("moneycontrol")), "news site excluded");
  assert.equal(g.compose?.kind, "debate", JSON.stringify(g.compose));
  const v = await viewOf(g.compose!.debateId!);
  const d = (bseDebate = v.debate);
  assert.equal(d.id, "bse-500209-2026-09-30");
  assert.equal(d.metric.key, "operating_margin");
  assert.equal(d.metric.baseline, 21.0);
  assert.equal(d.reportingPeriod.label, "Q2 FY27");
  assert.equal(d.nextPeriod.label, "Q3 FY27");
  assert.equal(d.nextPeriod.endDate, "2026-12-31");
  assert.equal(d.sector, "it_services");
  assert.equal(d.facts.length, 3);
  assert.equal(d.bull.evidence.length, 2);
  assert.equal(d.bear.evidence.length, 2);
  assert.ok(d.sources.every((s) => s.publishedDate === "2026-10-23"), JSON.stringify(d.sources.map((s) => [s.publishedDate, s.publishedDateBasis])));
  assert.equal(d.infoCutoff, "2026-10-23");
  assert.equal(d.generation.mode, "rule-based");
  assert.equal(v.status, "open");
  await verifyCitations(d);
});

await test("Repeat search reuses the saved debate (no new web search)", async () => {
  const before = calls.filter((c) => c.includes("api.tavily.com")).length;
  const bse = (await lookup("INFY")).listings.find((l) => l.exchange === "BSE")!;
  const g = await generate(bse);
  assert.equal(g.start.kind, "cached");
  assert.equal(g.start.debateId, "bse-500209-2026-09-30");
  assert.equal(calls.filter((c) => c.includes("api.tavily.com")).length, before);
});

await test("Featured Infosys (NSE) opens the editorial archive debate from cache", async () => {
  const nse = (await lookup("Infosys")).listings.find((l) => l.exchange === "NSE")!;
  const g = await generate(nse);
  assert.equal(g.start.kind, "cached");
  assert.equal(g.start.debateId, "nse-infy-2026-09-30");
});

await test("Overseas stock outside the archive (Nasdaq fixture company via SEC EDGAR)", async () => {
  const r = await lookup("Contoso");
  const l = r.listings.find((x) => x.symbol === "CTSO")!;
  assert.equal(l.exchange, "NASDAQ");
  assert.equal(l.currency, "USD");
  const g = await generate(l);
  assert.equal(g.compose?.kind, "debate", JSON.stringify(g.compose ?? g.start));
  const d = (await viewOf(g.compose!.debateId!)).debate;
  assert.equal(d.metric.baseline, 18.4);
  assert.equal(d.reportingPeriod.endDate, "2026-09-30");
  assert.equal(d.nextPeriod.endDate, "2026-12-31");
  assert.ok(d.sources[0].url.includes("sec.gov"));
  assert.equal(d.sources[0].publishedDate, "2026-11-05");
  assert.ok(d.facts.some((f) => /17\.5%–18/.test(f.text)), "guidance captured");
  await verifyCitations(d);
});

await test("Bank chooses net interest margin", async () => {
  const l = (await lookup("Kaveri Bank")).listings[0];
  const g = await generate(l);
  assert.equal(g.compose?.kind, "debate", JSON.stringify(g.compose ?? g.start));
  const d = (await viewOf(g.compose!.debateId!)).debate;
  assert.equal(d.sector, "bank");
  assert.equal(d.metric.key, "nim");
  assert.equal(d.metric.baseline, 3.42);
  assert.equal(d.metric.decimals, 2);
  await verifyCitations(d);
});

await test("Insufficient data: only news/aggregator pages → report of what was found and missing", async () => {
  const l = (await lookup("Tiny Widgets")).listings[0];
  const g = await generate(l);
  assert.equal(g.start.kind, "insufficient");
  const rep = g.start.report!;
  assert.ok(rep.sources.length >= 2 && rep.sources.every((s) => !s.official));
  assert.ok(rep.missing.some((m) => /official earnings release/i.test(m)));
});

await test("Insufficient data: official page without a margin figure", async () => {
  const l = (await lookup("Brightpath")).listings[0];
  assert.equal(l.exchange, "LSE");
  const g = await generate(l);
  assert.equal(g.compose?.kind, "insufficient", JSON.stringify(g.compose));
  const rep = g.compose!.report!;
  assert.ok(rep.found.some((f) => /period ended 30 Sep 2026/.test(f)), rep.found.join(" | "));
  assert.ok(rep.missing.some((m) => /margin measure/i.test(m)), rep.missing.join(" | "));
});

await test("Votes: one per visitor, switching sides moves the vote", async () => {
  const id = "nse-infy-2026-09-30";
  const v = (side: string) => J<{ votes: { bull: number; bear: number } }>(vote(post(`/api/d/${id}/vote`, { side, voter: "visitor-abc-123" }), ctx({ id })));
  await v("bull"); const a = await v("bull");
  assert.deepEqual(a.votes, { bull: 1, bear: 0 });
  const b = await v("bear");
  assert.deepEqual(b.votes, { bull: 0, bear: 1 });
});

await test("Settlement: finds the next-period figure, records the outcome, keeps the original arguments", async () => {
  const kv = store();
  const original: Debate = { ...bseDebate, id: "test-settle-q1", metric: { ...bseDebate.metric, baseline: 21.1 },
    reportingPeriod: { label: "Q1 FY27", endDate: "2026-06-30" }, nextPeriod: { label: "Q2 FY27", endDate: "2026-09-30" }, sources: [] };
  await kv.set("debates/test-settle-q1", original);
  const r = await checkResults(original, { force: true, deadlineMs: 20000 });
  assert.ok(r.outcome, r.note);
  assert.equal(r.outcome!.value, 21.0);
  assert.equal(r.outcome!.result, "bear");
  assert.ok(r.outcome!.source.url.endsWith(".pdf"));
  const v = await viewOf("test-settle-q1");
  assert.equal(v.status, "settled");
  assert.deepEqual(v.debate, original, "debate text untouched");
  const again = await checkResults(original, { force: true });
  assert.equal(again.note, "Already settled.");
});

await test("Settled featured debate shows outcome; draw rule at reported precision", async () => {
  const v = await viewOf("nse-infy-2026-06-30");
  assert.equal(v.status, "settled");
  assert.equal(v.outcome?.result, "bear");
  assert.equal(judge(21.0, 21.0, 1), "draw");
  assert.equal(judge(21.0, 21.04, 1), "draw");
  assert.equal(judge(21.0, 21.1, 1), "bull");
  assert.equal(judge(3.42, 3.41, 2), "bear");
});

await test("Unknown debate id → 404", async () => {
  const r = await getD(new Request("http://x/api/d/nope"), ctx({ id: "nope" }));
  assert.equal(r.status, 404);
});

// ---- regressions found in the live run with real providers (Nov 2026) ----
const { candidateDate, isOfficialHost } = await import("../netlify/lib/discover");
const { calculatedMargin, periodEnds, segmentScore, analyze: runAnalyze } = await import("../netlify/lib/analyze");

await test("Live regression: dates in NSE/company URLs are read (DDMMYYYYHHMMSS, YYYY-MM)", async () => {
  assert.equal(candidateDate("https://nsearchives.nseindia.com/corporate/DEEPTI_15072026152339_NSEBSE_30.pdf", "x"), "2026-07-15");
  assert.equal(candidateDate("https://www.ril.com/sites/default/files/2026-10/30102026_Media%20Release.pdf", "Media Release"), "2026-10-30");
  assert.equal(candidateDate("https://x.com/a.pdf", "y", "Sat, 25 Apr 2026 10:00:00 GMT"), "2026-04-25");
});

await test("Live regression: other companies' exchange filings and look-alike domains are not official", async () => {
  const ril: Listing = { name: "Reliance Industries Limited", symbol: "RELIANCE", exchange: "NSE", exchangeName: "", country: "India", currency: "INR", source: "curated", irDomain: "ril.com" };
  assert.equal(isOfficialHost("nsearchives.nseindia.com", ril, "Financial Results - Varroc"), false);
  assert.equal(isOfficialHost("nsearchives.nseindia.com", ril, "October 30, 2026 - Reliance Industries Limited"), true);
  assert.equal(isOfficialHost("investor.reliance.com", ril, "Reliance, Inc."), false);
  const hdfc: Listing = { ...ril, name: "HDFC Bank Limited", symbol: "HDFCBANK", irDomain: "hdfcbank.com" };
  assert.equal(isOfficialHost("www.hdfc.bank.in", hdfc, "Q2 presentation"), true, "RBI .bank.in domain accepted");
  assert.equal(isOfficialHost("www.icici.bank.in", hdfc, "x"), false);
});

await test("Live regression: consolidated table row beats a subsidiary's margin", async () => {
  const listing: Listing = { name: "Reliance Industries Limited", symbol: "RELIANCE", exchange: "NSE", exchangeName: "", country: "India", currency: "INR", source: "curated" };
  assert.equal(segmentScore("RRVL EBITDA decreased 8.6% Y-o-Y, with margin at 7.8%", listing.name, listing.symbol) < 1, true);
  assert.equal(segmentScore("RIL consolidated EBITDA margin (%) 17.2 15.9", listing.name, listing.symbol), 1, "own initials are not a segment");
  const doc = { url: "https://www.ril.com/r.pdf", title: "Media Release", docType: "Press release" as const, official: true, readVia: "direct PDF" as const, searchDate: "2026-10-30",
    units: [
      { locator: "p. 1", text: "Mumbai, October 30, 2026\nRIL results for the quarter ended September 30, 2026 (2Q FY27)\nParticulars 2Q FY27 1Q FY27 2Q FY26\n2 EBITDA 62,409 54,067 50,367\n3 EBITDA margin (%) 17.2 15.9 17.8\nRevenue grew by 27.8% Y-o-Y to a record level this quarter.\nCost efficiency programmes and operating leverage supported margins across the businesses.\nOperating leverage and pricing actions helped margins improve across key segments." },
      { locator: "p. 10", text: "RRVL EBITDA decreased 8.6% Y-o-Y with EBITDA margin at 7.8%.\nMargin moderation of 120 bps due to planned investment phase and input-cost inflation absorbed for customers.\nWe saw softer demand in the environment for discretionary clients this quarter overall.\nManagement flagged headwinds from pressure on margins in the coming quarter for retail." },
    ] };
  const r = runAnalyze({ listing, docs: [doc], today: "2026-11-28" });
  assert.equal(r.kind, "debate", JSON.stringify(r));
  if (r.kind !== "debate") return;
  assert.equal(r.debate.metric.label, "EBITDA margin");
  assert.equal(r.debate.metric.baseline, 17.2);
  assert.equal(r.debate.reportingPeriod.label, "Q2 FY27");
  assert.ok(r.debate.facts.some((f) => /15\.9%/.test(f.text)), "previous quarter read from 1Q FY27 column");
  assert.ok(/EBITDA/.test(r.debate.question), "acronym kept in capitals");
});

await test("Live regression: margin calculated from income statement when none is printed", async () => {
  const doc = { url: "https://www.sec.gov/x.htm", title: "Earnings release", docType: "Press release" as const, official: true, readVia: "direct HTML" as const,
    units: [{ locator: "section 2", text: "Three Months Ended\n| September 30,\n| 2026\n| 2025\nTotal revenue\n|\n| 92,279\n|\n| 77,673\nOperating income\n|\n| 45,915\n|\n| 37,961\n" }] };
  const c = calculatedMargin([doc], "2026-09-30");
  assert.ok(c);
  assert.equal(c!.cur, 49.8);
  assert.equal(c!.prev, 48.9);
  assert.equal(c!.compareLabel, "the same quarter a year earlier");
});

await test("Live regression: numeric and ordinal period dates in Indian filings", async () => {
  assert.deepEqual(periodEnds("results for the quarter ended 30.09.2026"), ["2026-09-30"]);
  assert.deepEqual(periodEnds("for the period ended 30\" September 2026."), ["2026-09-30"]);
});

await test("Market data: symbol mapping, stats from weekly closes, news filtered to the company", async () => {
  const { avSymbol, marketSnapshot } = await import("../netlify/lib/market");
  const { companyNews } = await import("../netlify/lib/news");
  assert.equal(avSymbol({ symbol: "500209", exchange: "BSE", name: "Infosys Limited" }), "INFY.BSE");
  assert.equal(avSymbol({ symbol: "INFY", exchange: "NSE", name: "Infosys Limited" }), "INFY.BSE");
  assert.equal(avSymbol({ symbol: "MSFT", exchange: "NASDAQ", name: "Microsoft Corp" }), "MSFT");
  assert.equal(avSymbol({ symbol: "SHEL", exchange: "LSE", name: "Shell plc" }), "SHEL.LON");
  const l: Listing = { name: "Infosys Limited", symbol: "INFY", exchange: "NSE", exchangeName: "", country: "India", currency: "INR", source: "curated" };
  const { snap } = await marketSnapshot(l);
  assert.ok(snap);
  assert.equal(snap!.last, 159);
  assert.equal(snap!.asOf, "2026-11-27");
  assert.equal(snap!.change1w, Math.round(((159 - 158) / 158) * 10000) / 100);
  assert.equal(snap!.high52, 159);
  assert.ok(snap!.series.length >= 52 && snap!.series.length <= 53, String(snap!.series.length));
  const before = calls.filter((c) => c.includes("TIME_SERIES_WEEKLY")).length;
  await marketSnapshot(l);
  assert.equal(calls.filter((c) => c.includes("TIME_SERIES_WEEKLY")).length, before, "second view served from cache");
  const n = await companyNews(l);
  assert.equal(n.items.length, 1, "unrelated headline dropped");
  assert.equal(n.items[0].date, "2026-10-24");
});

await test("Prices: daily bars (EODHD/Marketstack) give 1-week change from 5 trading days back", async () => {
  const { snapshotFrom } = await import("../netlify/lib/market");
  const l: Listing = { name: "X", symbol: "X", exchange: "NASDAQ", exchangeName: "", country: "United States", currency: "USD", source: "sec" };
  const bars = Array.from({ length: 300 }, (_, i) => ({ d: new Date(Date.UTC(2025, 9, 1) + i * 864e5).toISOString().slice(0, 10), c: 100 + i, v: 10 }));
  const snap = snapshotFrom(bars, l, "X.US", "daily", "EODHD (daily, end of day)")!;
  assert.equal(snap.last, 399);
  assert.equal(snap.change1w, Math.round(((399 - 393) / 393) * 10000) / 100);
  assert.equal(snap.interval, "daily");
  assert.equal(snap.avgWeeklyVolume, 10);
});

console.log(results.join("\n"));
console.log(`\n${passed}/${results.length} passed`);
rmSync(dir, { recursive: true, force: true });
if (passed !== results.length) process.exit(1);
