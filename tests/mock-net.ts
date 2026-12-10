// Recorded-style responses for every external host the functions call.
// Shapes follow the providers' documented responses (Alpha Vantage SYMBOL_SEARCH,
// SEC submissions/index JSON, Tavily /search and /extract).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
export const calls: string[] = [];

const INFY_DOCS = "https://www.infosys.com/investors/reports-filings/quarterly-results/2026-2027/q2/documents";
const PDFS: Record<string, string> = {
  [`${INFY_DOCS}/ifrs-usd-press-release.pdf`]: "infy-q2-press-release.pdf",
  [`${INFY_DOCS}/fact-sheet.pdf`]: "infy-q2-fact-sheet.pdf",
  [`${INFY_DOCS}/transcripts/earningscall.pdf`]: "infy-q2-earnings-call.pdf",
  "https://www.kaveribank.example/investors/q2fy27-results.pdf": "kaveri-q2-results.pdf",
};

const CONTOSO_EX99 = `<html><body><h1>Contoso Analytics Reports Third-Quarter Fiscal 2026 Results</h1>
<p>REDMOND, Wash., November 5, 2026 — Contoso Analytics Inc. (NASDAQ: CTSO) today reported results for the quarter ended September 30, 2026.</p>
<h2>Third-quarter highlights</h2>
<p>Revenue was $812 million, up 11% year-over-year. Subscription revenue grew 15% year-over-year.</p>
<p>GAAP operating margin was 18.4%, up 120 basis points year-over-year.</p>
<p>Remaining performance obligations rose 19% to $3.1 billion, reflecting strong bookings growth of 22%.</p>
<p>Cost efficiency initiatives reduced general and administrative expense to 7.9% of revenue.</p>
<h2>Outlook</h2>
<p>For the fourth quarter, the company expects revenue of $830 million to $845 million and an operating margin outlook of 17.5% to 18.0%, reflecting annual salary increases effective in October and the integration costs of the Fabrikam acquisition, which we expect to be dilutive to margin by about 60 basis points.</p>
<p>Seasonally weaker holiday season usage typically lowers consumption revenue in the fourth quarter.</p>
<h2>Forward-looking statements</h2><p>This release contains forward-looking statements that involve risks.</p>
</body></html>`;

const BRIGHTPATH_HTML = `<html><body><h1>Brightpath Holdings plc — Investors</h1>
<p>Brightpath Holdings plc announces its trading update for the six months ended 30 September 2026.</p>
<p>Trading in the period was in line with the Board's expectations. The Board will announce interim results in due course.</p>
<p>Our strategy remains focused on disciplined growth across our three divisions.</p></body></html>`;

function res(body: string | Uint8Array, type = "application/json", status = 200) {
  return new Response(body as BodyInit, { status, headers: { "content-type": type } });
}

function tav(url: string, title: string, content = "", published_date: string | null = null) {
  return { url, title, content, score: 0.8, published_date };
}

function tavilySearch(body: { query: string; include_domains?: string[]; topic?: string }) {
  const q = body.query.toLowerCase();
  if (body.topic === "news") {
    return q.includes("infosys")
      ? [tav("https://www.example-news.com/infosys-q2", "Infosys shares rise after Q2 results", "Infosys reported…", "2026-10-24"), tav("https://www.example-news.com/other", "Unrelated market wrap", "Markets closed flat", "2026-11-20")]
      : [];
  }
  const inc = body.include_domains ?? [];
  if (q.includes("infosys")) {
    const official = [
      tav(`${INFY_DOCS}/ifrs-usd-press-release.pdf`, "Infosys Q2 FY27 press release (IFRS USD)", "Operating margin was stable at 21.0%", "2026-10-23"),
      tav(`${INFY_DOCS}/fact-sheet.pdf`, "Fact Sheet - Consolidated Financial Data Q2 2026-27", "", "2026-10-23"),
      tav(`${INFY_DOCS}/transcripts/earningscall.pdf`, "Earnings conference call transcript Q2 FY27", "", "2026-10-23"),
    ];
    if (inc.includes("infosys.com")) return official;
    if (inc.length) return [];
    return [tav("https://www.moneycontrol.com/news/infosys-q2-results", "Infosys Q2 results: margin flat", "", "2026-10-23"), ...official];
  }
  if (q.includes("kaveri bank")) {
    if (inc.length) return [];
    return [
      tav("https://www.kaveribank.example/investors/q2fy27-results.pdf", "Kaveri Bank Q2 FY27 financial results press release", "", "2026-11-04"),
      tav("https://economictimes.indiatimes.com/kaveri-bank-q2", "Kaveri Bank Q2: NIM slips", "", "2026-11-04"),
    ];
  }
  if (q.includes("tiny widgets")) {
    if (inc.length) return [];
    return [
      tav("https://www.moneycontrol.com/india/stockpricequote/tiny-widgets", "Tiny Widgets share price", "", null),
      tav("https://www.screener.in/company/TINYW/", "Tiny Widgets Ltd financials", "", null),
    ];
  }
  if (q.includes("brightpath")) {
    if (inc.length) return [];
    return [tav("https://www.brightpathholdings.example/investors", "Brightpath Holdings plc investors trading update", "", "2026-10-15")];
  }
  return [];
}

export async function mockFetch(url: string, init?: RequestInit): Promise<Response> {
  calls.push(`${init?.method ?? "GET"} ${url}`);
  const u = new URL(url);
  if (u.host === "www.alphavantage.co" && u.searchParams.get("function") === "TIME_SERIES_WEEKLY") {
    // 60 weeks rising from 100 to 159, last week 2026-11-27
    const series: Record<string, { "4. close": string; "5. volume": string }> = {};
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.UTC(2026, 10, 27) - (59 - i) * 7 * 864e5).toISOString().slice(0, 10);
      series[d] = { "4. close": String(100 + i), "5. volume": "1000" };
    }
    return res(JSON.stringify({ "Meta Data": {}, "Weekly Time Series": series }));
  }
  if (u.host === "www.alphavantage.co") {
    const kw = (u.searchParams.get("keywords") || "").toLowerCase();
    const m = (symbol: string, name: string, region: string, currency: string) =>
      ({ "1. symbol": symbol, "2. name": name, "3. type": "Equity", "4. region": region, "5. marketOpen": "", "6. marketClose": "", "7. timezone": "", "8. currency": currency, "9. matchScore": "0.9" });
    const table: Record<string, unknown[]> = {
      infy: [m("INFY", "Infosys Ltd", "United States", "USD"), m("INFY.BSE", "Infosys Limited", "India/Bombay", "INR")],
      "kaveri bank": [m("KAVERIBNK.BSE", "Kaveri Bank Limited", "India/Bombay", "INR")],
      contoso: [m("CTSO", "Contoso Analytics Inc", "United States", "USD")],
      "tiny widgets": [m("TINYW.BSE", "Tiny Widgets Limited", "India/Bombay", "INR")],
      brightpath: [m("BRPT.LON", "Brightpath Holdings plc", "United Kingdom", "GBX")],
    };
    return res(JSON.stringify({ bestMatches: table[kw] ?? [] }));
  }
  if (u.host === "www.sec.gov" && u.pathname === "/files/company_tickers_exchange.json") {
    return res(JSON.stringify({ fields: ["cik", "name", "ticker", "exchange"], data: [[1067491, "INFOSYS LTD", "INFY", "NYSE"], [1234567, "Contoso Analytics Inc.", "CTSO", "Nasdaq"]] }));
  }
  if (u.host === "data.sec.gov" && u.pathname === "/submissions/CIK0001234567.json") {
    return res(JSON.stringify({ filings: { recent: {
      accessionNumber: ["0001234567-26-000041", "0001234567-26-000039"], form: ["8-K", "10-Q"], filingDate: ["2026-11-05", "2026-11-06"],
      reportDate: ["2026-11-05", "2026-09-30"], items: ["2.02,9.01", ""], primaryDocument: ["ctso-8k.htm", "ctso-10q.htm"] } } }));
  }
  if (u.host === "data.sec.gov") return res("{}", "application/json", 404);
  if (u.host === "www.sec.gov" && u.pathname.endsWith("/000123456726000041/index.json")) {
    return res(JSON.stringify({ directory: { item: [{ name: "ctso-8k.htm" }, { name: "ctso-ex99_1.htm" }] } }));
  }
  if (u.host === "www.sec.gov" && u.pathname.endsWith("ctso-ex99_1.htm")) return res(CONTOSO_EX99, "text/html");
  if (u.host === "www.sec.gov" && u.pathname.endsWith("ctso-10q.htm")) return res("<html><body><p>Quarterly report.</p></body></html>", "text/html");
  if (u.host === "api.tavily.com" && u.pathname === "/search") {
    const body = JSON.parse(String(init?.body ?? "{}"));
    return res(JSON.stringify({ query: body.query, results: tavilySearch(body) }));
  }
  if (u.host === "api.tavily.com" && u.pathname === "/extract") return res(JSON.stringify({ results: [], failed_results: [] }));
  if (PDFS[url]) return res(readFileSync(path.join(FIX, PDFS[url])), "application/pdf");
  if (url === "https://www.brightpathholdings.example/investors") return res(BRIGHTPATH_HTML, "text/html");
  return res("not found", "text/plain", 404);
}
