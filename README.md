# Bull vs Bear

A public website where a visitor types a company name or ticker. The server then searches the web for that company's latest official results documents, reads them, and publishes one testable question with a bull case and a bear case. Every figure links to the page it came from. Visitors can pick a side, share a permanent link, and reveal the actual figure once the next results are out.

React + TypeScript (Vite) frontend, Netlify Functions backend, Netlify Blobs for storage. Everything runs on Netlify, so the site works with your laptop off.

---

## 1. Keys and settings

Set these in Netlify under **Project configuration → Environment variables**. They stay on the server; the browser never sees them. A blank template is in `.env.example`.

| Variable | Required? | What it does | Where to get it |
|---|---|---|---|
| `ALPHA_VANTAGE_API_KEY` | Recommended | Company/ticker lookup (`SYMBOL_SEARCH`) for international listings and BSE. Results are cached for 30 days per query. | https://www.alphavantage.co/support/#api-key |
| `TAVILY_API_KEY` | **Yes** | Searches the web for the latest results release, presentation or filing. Also extracts text when a company site blocks the server. | https://app.tavily.com |
| `EODHD_API_KEY` | Optional | Daily end-of-day prices for US listings: a 1-year daily chart and stats. The free plan allows 20 requests a day and covers US exchanges only. | https://eodhd.com/register |
| `MARKETSTACK_API_KEY` | Optional | Backup daily prices for US listings when the other providers are out of requests. The free plan allows 100 requests a month. | https://marketstack.com/signup/free |
| `SEC_USER_AGENT` | Recommended | Not a key. It identifies the site to SEC EDGAR, which is required for US filings and gives exact NYSE/Nasdaq listings. Use a value like `Your Name you@example.com`. | https://www.sec.gov/os/accessing-edgar-data |
| `AI_PROVIDER` | Optional | `anthropic` or `openai` (`openai` also covers any OpenAI-compatible endpoint, such as Gemini). Leave blank for free, rule-based debates. | n/a |
| `AI_API_KEY` | Optional | Key for the provider above. | Anthropic: https://console.anthropic.com/settings/keys · OpenAI: https://platform.openai.com/api-keys · Gemini: https://aistudio.google.com/app/apikey |
| `AI_MODEL` | Optional | Model name. Defaults: `claude-haiku-5-5` (Anthropic) and `gpt-4o-mini` (OpenAI). Set it explicitly for any other provider. | The provider's model list |
| `AI_BASE_URL` | Optional | Only for OpenAI-compatible providers other than OpenAI. For Gemini: `https://generativelanguage.googleapis.com/v1beta/openai/` | https://ai.google.dev/gemini-api/docs/openai |
| `REFRESH_DAYS` | Optional (default 7) | How long a saved debate is reused before the site checks that company for a newer filing. | n/a |
| `MAX_GENERATIONS_PER_DAY` | Optional (default 60) | Daily cap on new research runs, so a traffic spike can't use up the free search credits. | n/a |

### Why these providers

I evaluated them against https://github.com/public-apis/public-apis and the providers' own documentation in November 2026.

- **Alpha Vantage** (listed in public-apis, Finance). The free tier allows 25 requests a day. Coverage includes US, LSE, TSX, Xetra, Shanghai, Shenzhen and BSE (documented `.BSE` suffix). **NSE is not in its documented examples**, so the site adds a curated list of about 45 widely followed Indian companies with their NSE symbols, BSE codes and investor-relations domains (`netlify/lib/listings.ts`). US listings are also matched against the SEC's free ticker file, which gives the exact exchange.
  - *Licence:* Alpha Vantage's terms grant the free key for "personal, non-commercial use", and treat use that lets other people access information as possibly commercial. The site only displays listing names and tickers, never prices, but if you run it publicly, email premium@alphavantage.co to confirm. They also offer unlimited access for verified open-source or educational projects.
- **Tavily** (documented web-search API built for AI agents). The free tier gives 1,000 credits a month with no card. Each new debate uses about 3 search credits, plus extract credits only when a company site blocks direct downloads. Searches are cached for a day and debates for `REFRESH_DAYS`, so repeat visitors cost nothing.
- **SEC EDGAR** (listed in public-apis). Free and official. Used for US companies: the latest 8-K earnings release (Exhibit 99.1) and the 10-Q.
- **Exchange and investor-relations sites** (BSE, NSE, company IR pages) are searched through Tavily with domain filters. This is the fallback whenever a market isn't covered.
- **Netlify Blobs**: built-in key-value storage, no setup needed.

## 2. Deploy from GitHub to Netlify, in the browser only

1. **Create the repository.** Go to https://github.com/new, name it `bull-vs-bear`, leave "Add a README" unticked, and click **Create repository**.
2. **Upload the code.** On the new repo's page, click **uploading an existing file**. Unzip `bull-vs-bear.zip` on your computer, open the `bull-vs-bear` folder, select **everything inside it** (including `.gitignore` and `.env.example`; turn on "show hidden files" if you can't see them) and drag it onto the page. There are about 50 files, under GitHub's 100-files-per-upload limit. Click **Commit changes**.
   - Check that `package.json`, `netlify.toml`, `src/` and `netlify/` sit at the top level of the repo, not inside an extra folder.
3. **Connect Netlify.** Go to https://app.netlify.com, choose **Add new project → Import an existing project → GitHub**, authorise, and pick `bull-vs-bear`.
4. **Build settings.** Netlify reads them from `netlify.toml`: build command `npm run build`, publish directory `dist`, functions directory `netlify/functions`. Leave the fields as detected.
5. **Add the keys.** Before the first deploy, or right after it: **Project configuration → Environment variables → Add a variable**. Add `TAVILY_API_KEY`, `ALPHA_VANTAGE_API_KEY` and `SEC_USER_AGENT` (and the AI ones if you want them). Scope: all, or at least Functions.
6. **Deploy.** Click **Deploy** (or **Deploys → Trigger deploy → Deploy project** if you added keys afterwards). Wait for "Published".
7. **Self-test.** Open `https://<your-site>.netlify.app/status`. The table should show the keys as Set. Run the four scenarios: Indian stock, overseas stock, ambiguous ticker, little data. For each debate it creates, the page also checks that the shared link survives a refresh, that every source link opens, and that a repeat search reuses the saved debate.

After this, each commit you make in the GitHub web editor redeploys automatically. The daily results check (`settle-scheduled`) is registered as a Netlify Scheduled Function and runs on Netlify's servers.

## 3. Market data, news, dark mode

- **Share price and 1-year chart:** providers are tried in order, and the first that answers is used:
  1. EODHD, for daily US bars
  2. Alpha Vantage `TIME_SERIES_WEEKLY`, for weekly bars on US, BSE, LSE, TSX and others, with the full history in one call. Indian listings use the BSE line keyed by the NSE-style name, for example `INFY.BSE`.
  3. Marketstack, for daily US bars.

  EODHD and Marketstack's free plans don't cover NSE or BSE, so Indian stocks always use Alpha Vantage. Prices are cached for 12 hours, and a daily job (`prices-scheduled`) refreshes up to 10 debated companies, so the ticker tape stays current.
- **Key stats:** last weekly close, 1-week change, 52-week high and low, 1-year return and average weekly volume, all calculated from the weekly closes. Alpha Vantage's company overview (market cap, P/E) is a paid feature, so those are not shown.
- **Recent news:** Tavily news search over the last 30 days, cached for 6 hours. Quote pages, social posts and news-index pages are filtered out. News is shown for context and never used as evidence.
- **Alpha Vantage budget (25 requests a day, free):** about 10 go to the daily price refresh. Each other company page costs 1 request at most every 12 hours, and lookups are cached for 30 days. With heavier traffic, upgrade the key or lower the refresh count in `prices-scheduled.mts`.
- **Dark mode:** a toggle in the header. The site opens light by default, and the choice is remembered in the browser. The dark palette follows the same 60-30-10 split, and every text pairing passes WCAG AA.
- **Motion:** headline rise and search-box lift on load, a scrolling ticker tape (pauses on hover), price and fork charts that draw in, scroll reveals, an animated vote bar and 52-week marker, a stamp-in verdict and a count-up result figure. All of it switches off when the visitor's device asks for reduced motion.

## 4. How it works

```
Browser                          Netlify Functions                          Providers
-------                          -----------------                          ---------
search box  ── /api/search ───▶  curated list + Alpha Vantage + SEC     ─▶  alphavantage.co, sec.gov
"Generate"  ── /api/debate/start ▶ cache hit? → return saved debate
                                 else discover filings                  ─▶  Tavily (IR site, BSE/NSE), EDGAR
            ── /api/debate/read ×N ▶ open each PDF/HTML, keep page numbers ─▶ company site (or Tavily extract)
            ── /api/debate/compose ▶ period, metric, facts, both cases; save once
/d/:id      ── /api/d/:id ──────▶ debate + votes + outcome (separate keys)
daily       ── settle-scheduled ─▶ look for next period's figure, record outcome, never edit the debate
```

Each step is a short request, well under Netlify's function time limit, and the browser drives the steps so visitors see progress.

- **Cache key:** `exchange + ticker + period end`, for example `nse-infy-2026-09-30`. That is also the permanent URL: `/d/nse-infy-2026-09-30`.
- **Metric choice:** whichever margin the company itself features most prominently: net interest margin for banks; operating, EBITDA, EBIT or gross margin for others. Headline tables and early pages count more, and lines that name a subsidiary or segment count less. If the company prints no margin at all, operating margin is calculated as operating income ÷ revenue from its income statement and labelled "(calculated)".
- **Fairness:** only official sources (company, press wire, exchange or regulator) count as evidence. Both sides use the same set of documents. If there isn't enough for a fair debate (no official document, no repeat metric, fewer than two points per side), the visitor sees what was found and what is missing.
- **AI is optional:** without a key, rules write the debate. With a key, the AI may only reword and choose among quotes the rules already found. Its draft is rejected if it cites anything else or introduces a new number.
- **Settlement:** compared at the company's reported precision. Equal means a draw. Outcomes are stored under `outcomes/<id>` and written once.

## 5. Featured archive

`shared/featured.ts` holds five hand-checked debates, each built only from the company's own documents (press release, fact sheet or presentation, earnings-call transcript):

| Company | Question | Status |
|---|---|---|
| Infosys (NSE: INFY) | Q3 FY27 operating margin above 21.0%? | Awaiting results |
| Infosys (NSE: INFY) | Q2 FY27 operating margin above 21.1%? | Settled: 21.0%, Bear was right (reconstructed entry, labelled as such) |
| TCS (NSE: TCS) | Q3 FY27 operating margin above 24.0%? | Awaiting results |
| HDFC Bank (NSE: HDFCBANK) | Q3 FY27 net interest margin above 3.16%? | Awaiting results |
| Accenture (NYSE: ACN) | Q1 FY27 GAAP operating margin above 15.3%? | Awaiting results (quarter ends 30 Nov 2026) |

The searchable Indian list (`netlify/lib/listings.ts`) covers about 90 widely followed companies on both NSE and BSE. Everything else is found through Alpha Vantage and the SEC ticker file.

## 6. Tested against the real web (28 Nov 2026)

These ran with real Tavily, Alpha Vantage and SEC EDGAR access, through the same three-step flow a visitor's browser uses:

| Scenario | Result |
|---|---|
| Indian stock, not in the archive: Reliance Industries (NSE) | Debate from the 30 Oct 2026 Q2 media release on ril.com, read as a 42-page PDF. EBITDA margin 17.2% (15.9% in 1Q FY27), cited to p. 1. |
| Overseas stock, not in the archive: Microsoft (Nasdaq) | Debate from the 8-K Exhibit 99.1 and 10-Q on SEC EDGAR. Operating margin calculated as 45,915 ÷ 92,279 = 49.8% (48.9% a year earlier). |
| Bank: HDFC Bank (BSE) | Debate from the bank's hdfc.bank.in presentation, BSE results filing and call transcript. NIM 3.16%. |
| Ambiguous ticker: INFY | Visitor chooses between NSE: INFY (INR), BSE: 500209 (INR) and NYSE: INFY (USD). |
| Little data: Kaushalya Infrastructure (BSE) | "Not enough evidence". The only filing is a scanned PDF with no margin figure; the page lists what was found and what is missing. |
| Source links | Every source link on every debate opened (HTTP 200). |
| Shared links | `/d/<id>` survives a browser refresh. |
| Repeat search | Returns the saved debate with no new web search. |

The live run found problems the offline fixtures could not, and each now has a regression test:

- a subsidiary's margin was chosen over the consolidated figure
- banks' new `.bank.in` sites were rejected
- dates in NSE URLs were not parsed
- other companies' exchange filings were counted as official
- companies that print no margin percentage (most US filers) are now handled with a calculated operating margin
- the Alpha Vantage per-second limit was misreported as the daily limit

**Known limits of the rule-based writer:** the third agreed fact or a piece of evidence can sometimes come from a business segment, not the whole company. The quote is always shown beside it, so readers can see which. Figures that appear only in charts are not read. Adding an AI key improves the wording, but never the numbers.

## 7. Run locally (optional)

```bash
npm install
npm test                          # 18 tests: pipeline fixtures, live-run regressions, market data
npm run build
MOCK=1 npx tsx tests/serve.ts     # site + functions at http://localhost:8888, no keys needed
```

`tests/serve.ts` without `MOCK=1` uses your real keys from the environment and a local store (set `BB_STORE_DIR`).

## 8. Design

The design is original, drawing on the Stitch mockups (side-by-side theses, agreed facts, verdict panel) and the portfolio sites in the reference PDF:

- the circular verdict stamp comes from Niccolò Miranda's stamp mark
- the series-code archive index comes from Bulbs' price list
- the pull-statement break and "View all (N)" count come from 2xA Studio
- the "fork" chart that draws itself in comes from Martin Ollivere's scroll-drawn illustrations, but here it carries data: the last figure, the two predictions, and where the actual figure landed
- the "Already debated" strip under the search box and the "Back to top" link come from Ollivere's client-logo strip and footer (text only, no brand logos)
- the featured-company switcher and "Next debate" link come from Thibaut Crépelle's works row, where picking a title swaps the detail view
- the measure "specimen" card on each debate comes from Danilo De Marco's type-specimen cards: name, value and tags
- the archive is grouped by quarter with apostrophe years ("Quarter to Sep '26") and a date range in the heading, after Maksym Bleibtgleich's year-grouped awards list

Colours follow a 60-30-10 split: Fog canvas, Ink structure, and Pine and Garnet as a complementary pair for the two sides, with Marker yellow reserved for the question and the verdict. All text pairings pass WCAG AA.
