// Featured archive. Every figure below was read from Infosys's own investor
// documents (links in `sources`). Page numbers follow each PDF's own page numbering.
// These entries are seeded into storage on first request so votes and
// outcomes work exactly like generated debates.

import type { Debate, Outcome, SourceDoc } from "./types";

const INFY_NSE = {
  name: "Infosys Limited",
  symbol: "INFY",
  exchange: "NSE",
  exchangeName: "National Stock Exchange of India",
  country: "India",
  currency: "INR",
  source: "curated" as const,
  irDomain: "infosys.com",
};

const Q2 = "https://www.infosys.com/investors/reports-filings/quarterly-results/2026-2027/q2/documents";
const Q1 = "https://www.infosys.com/investors/reports-filings/quarterly-results/2026-2027/q1/documents";

export const FEATURED_ID = "nse-infy-2026-09-30";

export const FEATURED_DEBATES: Debate[] = [
  {
    id: FEATURED_ID,
    schema: 1,
    createdAt: "2026-11-28T09:00:00.000Z",
    debateDate: "2026-11-28",
    infoCutoff: "2026-10-23",
    company: INFY_NSE,
    sector: "it_services",
    featured: true,
    reportingPeriod: { label: "Q2 FY27", endDate: "2026-09-30" },
    nextPeriod: { label: "Q3 FY27", endDate: "2026-12-31" },
    question: "Will Infosys report an operating margin above 21.0% for Q3 FY27 (quarter ending 31 Dec 2026)?",
    settlementRule:
      "Compare the consolidated operating margin Infosys reports for Q3 FY27 with 21.0%, at one decimal place. Higher → Bull. Lower → Bear. Exactly 21.0% → Draw.",
    metric: {
      key: "operating_margin",
      label: "Operating margin",
      unit: "%",
      baseline: 21.0,
      decimals: 1,
      why: "Infosys reports operating margin every quarter in its press release and fact sheet, to one decimal place, and guides a full-year range for it, so the next print settles the question without interpretation.",
    },
    facts: [
      {
        text: "Q2 FY27 operating margin was 21.0%, against 21.1% in Q1 FY27 and 21.0% in Q2 FY26.",
        citations: [
          { sourceId: "S2", locator: "p. 4, three-months income statement" },
          { sourceId: "S1", locator: "p. 1, key highlights", quote: "Operating margin was stable at 21.0%" },
        ],
      },
      {
        text: "FY27 operating-margin guidance is 20%–22%. H1 FY27 margin was 21.0%, the midpoint of that range.",
        citations: [
          { sourceId: "S1", locator: "p. 1, guidance for FY27", quote: "Operating margin of 20%-22%" },
          { sourceId: "S1", locator: "p. 1", quote: "Operating margin for H1 was at 21.0%." },
        ],
      },
      {
        text: "Q2 revenue was $5,145 million, up 1.2% quarter-on-quarter in constant currency. FY27 revenue guidance was revised to 1%–2% in constant currency.",
        citations: [
          { sourceId: "S1", locator: "p. 1", quote: "Revenues in CC terms grew by 1.5% YoY and 1.2% QoQ" },
          { sourceId: "S1", locator: "p. 1, guidance for FY27", quote: "Revenue growth of 1%-2% in constant currency" },
        ],
      },
    ],
    bull: {
      side: "bull",
      prediction: "Operating margin rises above 21.0% in Q3 FY27, as cost programmes and higher utilization outrun the October pay rise.",
      target: "> 21.0%",
      evidence: [
        {
          headline: "The cost programme is adding margin every quarter",
          text: "The CFO's Q2 margin walk credits Project Maximus with +20 bps, and management says the programme will offset the second-half headwinds it expects.",
          citations: [
            { sourceId: "S3", locator: "p. 6, CFO margin walk" },
            { sourceId: "S3", locator: "p. 8", quote: "will be partly offset by initiatives under Project Maximus" },
          ],
        },
        {
          headline: "Delivery is getting more efficient",
          text: "Utilization excluding trainees rose to 85.4% from 84.9% in Q1. The CFO also said that cutting subcontractor costs by 1% of revenue would add roughly 15–20 bps of margin.",
          citations: [
            { sourceId: "S2", locator: "p. 2, Effort & Utilization table" },
            { sourceId: "S3", locator: "p. 9", quote: "If you are able to bring the subcontractor down by 1%" },
          ],
        },
      ],
      rebuttal: {
        against: "October pay rises",
        text: "The pay rise comes in two phases. Only the October phase falls in Q3, and the rest takes effect in January, which is Q4. Infosys kept its 20%–22% range on 23 October with that timing already set. Margins of 21.1% and 21.0% in the last two quarters show it can absorb cost steps without a break.",
        citations: [
          { sourceId: "S3", locator: "p. 6", quote: "compensation hikes to most of our employees effective October '26" },
          { sourceId: "S1", locator: "p. 1, guidance for FY27", quote: "Operating margin of 20%-22%" },
        ],
      },
    },
    bear: {
      side: "bear",
      prediction: "Operating margin falls below 21.0% in Q3 FY27, as the October pay rise, furloughs and a seasonally weak quarter outweigh efficiency gains.",
      target: "< 21.0%",
      evidence: [
        {
          headline: "The pay rise lands in the first month of Q3",
          text: "Most employees received compensation hikes effective October 2026. The CFO named compensation hikes and softer revenue seasonality as second-half margin pressures.",
          citations: [
            { sourceId: "S3", locator: "p. 6", quote: "compensation hikes to most of our employees effective October '26" },
            { sourceId: "S3", locator: "p. 8", quote: "H2 margins will be impacted by compensation hikes, softer revenue seasonality" },
          ],
        },
        {
          headline: "Furloughs and acquisition costs",
          text: "Management said the company is entering the seasonally weaker part of the year, with furloughs affecting H2. It also put the acquisitions' drag at about 50 bps on full-year margin.",
          citations: [
            { sourceId: "S3", locator: "p. 12", quote: "we are entering the seasonally weaker part of the year" },
            { sourceId: "S3", locator: "p. 13", quote: "will have 50 bps impact on our margins overall" },
          ],
        },
      ],
      rebuttal: {
        against: "Project Maximus",
        text: "Project Maximus added 20 bps in Q2, yet margin still fell 10 bps quarter-on-quarter. Management calls the programme a partial offset, not a net driver. If it could not lift margin in a quarter without a pay rise, it is unlikely to in a quarter with one.",
        citations: [
          { sourceId: "S2", locator: "p. 4, three-months income statement" },
          { sourceId: "S3", locator: "p. 8", quote: "partly offset by initiatives under Project Maximus" },
        ],
      },
    },
    sources: [
      {
        id: "S1",
        title: "Infosys Q2 FY27 press release (IFRS, USD)",
        url: `${Q2}/ifrs-usd-press-release.pdf`,
        publisher: "infosys.com",
        docType: "Press release",
        publishedDate: "2026-10-23",
        publishedDateBasis: "document text",
        official: true,
        readVia: "editor",
      },
      {
        id: "S2",
        title: "Infosys fact sheet: consolidated financial data, Q2 2026-27",
        url: `${Q2}/fact-sheet.pdf`,
        publisher: "infosys.com",
        docType: "Fact sheet",
        publishedDate: "2026-10-23",
        publishedDateBasis: "editor",
        official: true,
        readVia: "editor",
      },
      {
        id: "S3",
        title: "Infosys Q2 FY27 earnings conference call transcript",
        url: `${Q2}/transcripts/earningscall.pdf`,
        publisher: "infosys.com",
        docType: "Earnings call transcript",
        publishedDate: "2026-10-23",
        publishedDateBasis: "document text",
        official: true,
        readVia: "editor",
      },
    ],
    generation: {
      mode: "editorial",
      notes: [
        "Featured example, written by hand from the three Infosys documents listed. Every number was checked against the cited page.",
        "Both sides use only documents published on 23 Oct 2026.",
      ],
    },
  },
  {
    id: "nse-infy-2026-06-30",
    schema: 1,
    createdAt: "2026-11-28T09:00:00.000Z",
    debateDate: "2026-11-28",
    infoCutoff: "2026-07-23",
    company: INFY_NSE,
    sector: "it_services",
    archiveNote:
      "Reconstructed entry, written on 28 Nov 2026 after the Q2 result was public. To keep it fair, both sides were limited to the three Q1 FY27 documents published on 23 Jul 2026, and nothing later was used in the arguments.",
    reportingPeriod: { label: "Q1 FY27", endDate: "2026-06-30" },
    nextPeriod: { label: "Q2 FY27", endDate: "2026-09-30" },
    question: "Will Infosys report an operating margin above 21.1% for Q2 FY27 (quarter ending 30 Sep 2026)?",
    settlementRule:
      "Compare the consolidated operating margin Infosys reports for Q2 FY27 with 21.1%, at one decimal place. Higher → Bull. Lower → Bear. Exactly 21.1% → Draw.",
    metric: {
      key: "operating_margin",
      label: "Operating margin",
      unit: "%",
      baseline: 21.1,
      decimals: 1,
      why: "Infosys reports operating margin every quarter in its press release and fact sheet, to one decimal place.",
    },
    facts: [
      {
        text: "Q1 FY27 operating margin was 21.1%, up from 20.9% in Q4 FY26 and 20.8% in Q1 FY26.",
        citations: [
          { sourceId: "S2", locator: "p. 3, consolidated statement of comprehensive income (US$)" },
          { sourceId: "S3", locator: "p. 7", quote: "gross margins improved by 60 bps sequentially" },
        ],
      },
      {
        text: "FY27 operating-margin guidance was kept at 20%–22%, and revenue guidance was revised to 1.5%–3.0% in constant currency.",
        citations: [
          { sourceId: "S3", locator: "p. 10", quote: "Margin guidance is maintained at 20% to 22%." },
          { sourceId: "S1", locator: "p. 1, guidance for FY27" },
        ],
      },
      {
        text: "Utilization excluding trainees was 84.9%, up from 83.0% in Q4 FY26.",
        citations: [
          { sourceId: "S2", locator: "p. 2, Effort & Utilization table" },
          { sourceId: "S3", locator: "p. 8", quote: "utilization, excluding trainees, improving by 1.9% to 84.9%" },
        ],
      },
    ],
    bull: {
      side: "bull",
      prediction: "Operating margin rises above 21.1% in Q2 FY27, because Q1's one-off hits fall away while efficiency gains continue.",
      target: "> 21.1%",
      evidence: [
        {
          headline: "Q1 absorbed a one-time hit",
          text: "The Q1 margin walk includes a 40 bps hit from a one-time revenue impact on a terminated programme. A one-off like that should not repeat in Q2.",
          citations: [{ sourceId: "S3", locator: "p. 8", quote: "40 bps from onetime revenue impact arising out of program termination" }],
        },
        {
          headline: "Structural levers are working",
          text: "Project Maximus contributed 20 bps in Q1, and management expects a lower onsite mix and continued efficiency work through the year.",
          citations: [
            { sourceId: "S3", locator: "p. 7", quote: "20 bps from Project Maximus" },
            { sourceId: "S3", locator: "p. 8", quote: "Onsite mix excluding new acquisitions to reduce by 75 bps" },
          ],
        },
      ],
      rebuttal: {
        against: "acquisition drag",
        text: "Pay rises, the largest cost lever, take effect in October, which is Q3, not Q2. The acquisition drag is spread across the year rather than concentrated in Q2, and management repeated that it is confident about the guidance.",
        citations: [
          { sourceId: "S3", locator: "p. 8", quote: "salary hikes to most of our employees effective October" },
          { sourceId: "S3", locator: "p. 14", quote: "we are still very confident of maintaining our margin guidance" },
        ],
      },
    },
    bear: {
      side: "bear",
      prediction: "Operating margin slips below 21.1% in Q2 FY27, as acquisition costs and ongoing AI investment absorb the gains.",
      target: "< 21.1%",
      evidence: [
        {
          headline: "Acquisitions dilute margin",
          text: "The CFO put the margin impact of the Optimum Healthcare and Stratus acquisitions at about 50 bps.",
          citations: [{ sourceId: "S3", locator: "p. 10", quote: "50 basis point impact from acquisitions of Optimum Healthcare and Stratus" }],
        },
        {
          headline: "Q1 softness carries into Q2",
          text: "AI sales and marketing investment cost 50 bps in Q1, and the CFO warned that Q1 weakness cascades into Q2.",
          citations: [
            { sourceId: "S3", locator: "p. 8", quote: "50 bps from investment in AI sales and marketing" },
            { sourceId: "S3", locator: "p. 11", quote: "whatever happens in Q1, it will have a cascading effect in Q2" },
          ],
        },
      ],
      rebuttal: {
        against: "one-offs falling away",
        text: "Q1's biggest tailwind, 70 bps of rupee depreciation, is not guaranteed to repeat. Utilization already jumped 1.9 points to 84.9%, leaving less room to gain there.",
        citations: [
          { sourceId: "S3", locator: "p. 7", quote: "70 bps from rupee depreciation" },
          { sourceId: "S3", locator: "p. 8", quote: "utilization, excluding trainees, improving by 1.9% to 84.9%" },
        ],
      },
    },
    sources: [
      {
        id: "S1",
        title: "Infosys Q1 FY27 press release (IFRS, USD)",
        url: `${Q1}/ifrs-usd-press-release.pdf`,
        publisher: "infosys.com",
        docType: "Press release",
        publishedDate: "2026-07-23",
        publishedDateBasis: "document text",
        official: true,
        readVia: "editor",
      },
      {
        id: "S2",
        title: "Infosys fact sheet: consolidated financial data, Q1 2026-27",
        url: `${Q1}/fact-sheet.pdf`,
        publisher: "infosys.com",
        docType: "Fact sheet",
        publishedDate: "2026-07-23",
        publishedDateBasis: "editor",
        official: true,
        readVia: "editor",
      },
      {
        id: "S3",
        title: "Infosys Q1 FY27 earnings conference call transcript",
        url: `${Q1}/transcripts/earningscall.pdf`,
        publisher: "infosys.com",
        docType: "Earnings call transcript",
        publishedDate: "2026-07-23",
        publishedDateBasis: "document text",
        official: true,
        readVia: "editor",
      },
    ],
    generation: {
      mode: "editorial",
      notes: ["Reconstructed archive entry. Arguments are limited to the Q1 FY27 documents."],
    },
  },
];


// ---------------------------------------------------------------- more featured companies

const TCS_Q2 = "https://www.tcs.com/content/dam/tcs/investor-relations/financial-statements/2026-27/q2";
const editorial = (title: string, url: string, docType: SourceDoc["docType"], date: string, id: string, publisher: string): SourceDoc =>
  ({ id, title, url, publisher, docType, publishedDate: date, publishedDateBasis: "document text", official: true, readVia: "editor" });

FEATURED_DEBATES.push(
  {
    id: "nse-tcs-2026-09-30",
    schema: 1,
    createdAt: "2026-11-28T10:00:00.000Z",
    debateDate: "2026-11-28",
    infoCutoff: "2026-10-08",
    company: { name: "Tata Consultancy Services Limited", symbol: "TCS", exchange: "NSE", exchangeName: "National Stock Exchange of India", country: "India", currency: "INR", source: "curated", irDomain: "tcs.com" },
    sector: "it_services",
    featured: true,
    reportingPeriod: { label: "Q2 FY27", endDate: "2026-09-30" },
    nextPeriod: { label: "Q3 FY27", endDate: "2026-12-31" },
    question: "Will TCS report an operating margin above 24.0% for Q3 FY27 (quarter ending 31 Dec 2026)?",
    settlementRule: "Compare the operating margin TCS reports for Q3 FY27 with 24.0%, at one decimal place. Higher → Bull. Lower → Bear. Exactly 24.0% → Draw.",
    metric: { key: "operating_margin", label: "Operating margin", unit: "%", baseline: 24.0, decimals: 1, why: "TCS puts operating margin in the first lines of every quarterly release and fact sheet, to one decimal place." },
    facts: [
      { text: "Q2 FY27 operating margin was 24.0%, the same as Q1 FY27 (24.0%, excluding exceptional items) and down from 25.2% in Q2 FY26.", citations: [{ sourceId: "S1", locator: "p. 1", quote: "Operating Margin at 24.0%" }, { sourceId: "S2", locator: "slides 5–6, operating margin chart" }] },
      { text: "Q2 revenue was ₹73,188 crore, up 1.3% quarter-on-quarter in rupees and 0.5% in constant currency.", citations: [{ sourceId: "S1", locator: "p. 1" }] },
      { text: "Q2 total contract value was US$9.6 billion, and management repeated its long-term margin aspiration of 26%–28%.", citations: [{ sourceId: "S1", locator: "p. 1" }, { sourceId: "S3", locator: "p. 14", quote: "continues to be 26% to 28%." }] },
    ],
    bull: {
      side: "bull", target: "> 24.0%",
      prediction: "Operating margin edges above 24.0% in Q3 FY27, as the bench hired in Q2 gets deployed and currency keeps helping.",
      evidence: [
        { headline: "A bench built ahead of demand", text: "TCS deliberately carried a larger bench in Q2 and says deployment follows hiring with a lag. As those people move onto billable work, revenue rises without new cost.", citations: [{ sourceId: "S3", locator: "p. 4", quote: "we have invested in a higher bench" }, { sourceId: "S3", locator: "p. 22", quote: "we need to get them, and then the deployment happens with a lag." }] },
        { headline: "Currency gains and a stated push higher", text: "The CFO said currency gains partly offset Q2's investment costs, and that the company will keep trying to lift margins.", citations: [{ sourceId: "S3", locator: "p. 4", quote: "we were able to mitigate these headwinds partly by currency gains" }, { sourceId: "S3", locator: "p. 15", quote: "we'll continue to endeavor to inch up on our margins." }] },
      ],
      rebuttal: { against: "the MHP acquisition", text: "The Porsche consulting arm (MHP) is still subject to regulatory approval, according to the release. Its roughly 50 bps drag only starts once the deal closes, so it may hit little or none of Q3.", citations: [{ sourceId: "S1", locator: "p. 3" }, { sourceId: "S3", locator: "p. 15", quote: "is likely to impact by about 50 basis points" }] },
    },
    bear: {
      side: "bear", target: "< 24.0%",
      prediction: "Operating margin slips below 24.0% in Q3 FY27, as furloughs, ongoing investment and the MHP deal weigh on it.",
      evidence: [
        { headline: "Furloughs and investment are named headwinds", text: "Management listed the usual December-quarter furloughs and continued ecosystem investment as the headwinds for the second half.", citations: [{ sourceId: "S3", locator: "p. 15", quote: "The normal furlough seasonality and our continued ecosystem investments would be our headwinds." }, { sourceId: "S3", locator: "p. 16", quote: "the furlough will be very similar to the previous years." }] },
        { headline: "An acquisition that dilutes margin", text: "The CFO put the margin impact of the MHP acquisition at about 50 basis points.", citations: [{ sourceId: "S3", locator: "p. 15", quote: "is likely to impact by about 50 basis points" }] },
      ],
      rebuttal: { against: "currency and bench deployment", text: "Q2's 24.0% already had help that may not repeat: a smaller performance-linked bonus payout. Meanwhile fees to external consultants rose to 6.8% of revenue from 5.9% in Q1.", citations: [{ sourceId: "S3", locator: "p. 20", quote: "we have had a lower outlay in performance-linked bonus this time." }, { sourceId: "S2", locator: "slide 15, cost ratios" }] },
    },
    sources: [
      editorial("TCS Q2 FY27 press release (Ind AS & IFRS, ₹)", `${TCS_Q2}/IND%20AS/Press%20Release%20-%20INR.pdf`, "Press release", "2026-10-08", "S1", "tcs.com"),
      editorial("TCS fact sheet: financial results, Quarter II FY 2026-27", `${TCS_Q2}/Presentations/Q2%202026-27%20Fact%20Sheet.pdf`, "Fact sheet", "2026-10-08", "S2", "tcs.com"),
      editorial("Transcript of the Q2 2026-27 earnings conference call (8 Oct 2026)", `${TCS_Q2}/Management%20Commentary/Transcript%20of%20the%20Q2%202026-27%20Earnings%20Conference%20Call%20held%20on%20Oct%208,%202026.pdf`, "Earnings call transcript", "2026-10-08", "S3", "tcs.com"),
    ],
    generation: { mode: "editorial", notes: ["Featured example, written by hand from the three TCS documents listed.", "Both sides use only documents published on 8 Oct 2026."] },
  },
  {
    id: "nse-hdfcbank-2026-09-30",
    schema: 1,
    createdAt: "2026-11-28T10:00:00.000Z",
    debateDate: "2026-11-28",
    infoCutoff: "2026-10-23",
    company: { name: "HDFC Bank Limited", symbol: "HDFCBANK", exchange: "NSE", exchangeName: "National Stock Exchange of India", country: "India", currency: "INR", source: "curated", irDomain: "hdfcbank.com" },
    sector: "bank",
    featured: true,
    reportingPeriod: { label: "Q2 FY27", endDate: "2026-09-30" },
    nextPeriod: { label: "Q3 FY27", endDate: "2026-12-31" },
    question: "Will HDFC Bank report a net interest margin above 3.16% (on total assets) for Q3 FY27 (quarter ending 31 Dec 2026)?",
    settlementRule: "Compare the net interest margin on total assets HDFC Bank reports for Q3 FY27 with 3.16%, at two decimal places. Higher → Bull. Lower → Bear. Exactly 3.16% → Draw.",
    metric: { key: "nim", label: "Net interest margin", unit: "%", baseline: 3.16, decimals: 2, why: "HDFC Bank reports net interest margin on total assets every quarter, to two decimal places. It is the core spread between what the bank earns on loans and pays for funds." },
    facts: [
      { text: "Q2 FY27 net interest margin was 3.16% on total assets (3.32% on interest-earning assets).", citations: [{ sourceId: "S1", locator: "§ Profit & Loss Account", quote: "Net interest margin was at 3.16% on total assets" }, { sourceId: "S3", locator: "p. 3", quote: "Net interest margin of 3.16% ^" }] },
      { text: "Net interest income grew 9.7% year-on-year to ₹346.2 billion.", citations: [{ sourceId: "S1", locator: "§ Profit & Loss Account", quote: "grew by 9.7% to ₹ 346.2 billion from ₹ 315.5 billion" }] },
      { text: "Average deposits rose 16.8% year-on-year and 5.1% on the quarter; CASA was 31.6% of total deposits at 30 Sep 2026.", citations: [{ sourceId: "S1", locator: "§ Balance Sheet", quote: "resulting in CASA deposits comprising 31.6% of total deposits" }] },
    ],
    bull: {
      side: "bull", target: "> 3.16%",
      prediction: "Net interest margin rises above 3.16% in Q3 FY27, as the rate cycle has turned and loans reprice faster than deposits.",
      evidence: [
        { headline: "Management says the margin has bottomed", text: "On the call, the CFO described the margin as being at the bottom, and the outgoing CEO said the trajectory turns upward from the next quarter.", citations: [{ sourceId: "S2", locator: "p. 9", quote: "at the bottom" }, { sourceId: "S2", locator: "p. 9", quote: "The trajectory will be upward from the next quarter onwards" }] },
        { headline: "Rates have turned up on a floating-rate book", text: "About 70% of the loan book is floating-rate, and management says margins are positioned to recover as rates rise.", citations: [{ sourceId: "S2", locator: "p. 9" }, { sourceId: "S2", locator: "p. 4", quote: "positioned for a reversal as we enter the upward rate cycle" }] },
      ],
      rebuttal: { against: "a costlier deposit mix", text: "Cost of funds held flat at about 4.4% even with the FCNR inflow. Meanwhile retail loans keep repricing, which management expects to show up over the next two quarters.", citations: [{ sourceId: "S2", locator: "p. 7" }, { sourceId: "S2", locator: "p. 8", quote: "across the next 2 quarters" }] },
    },
    bear: {
      side: "bear", target: "< 3.16%",
      prediction: "Net interest margin stays below 3.16% in Q3 FY27, as expensive time deposits and FCNR money weigh on funding costs.",
      evidence: [
        { headline: "A costlier deposit mix", text: "Time deposits grew much faster than current and savings accounts this quarter: about ₹1.3 trillion of the ₹1.57 trillion deposit increase.", citations: [{ sourceId: "S3", locator: "p. 2", quote: "Average time deposits QoQ ↑ ₹ 1.41 tn (6.9%)" }, { sourceId: "S2", locator: "p. 7" }] },
        { headline: "A full quarter of FCNR costs", text: "The CFO said the full-quarter impact of the FCNR deposits will be a headwind to the cost of funds, only partly offset by other funding choices.", citations: [{ sourceId: "S2", locator: "p. 9" }] },
      ],
      rebuttal: { against: "the margin has bottomed", text: "Management's own outlook is hedged. The CFO said the margin could be neutral to positive after offsets. Low-cost deposits are also getting harder to win across the industry.", citations: [{ sourceId: "S2", locator: "p. 9", quote: "neutral to positive" }, { sourceId: "S2", locator: "pp. 12–13" }] },
    },
    sources: [
      editorial("HDFC Bank news release: results for the quarter and half year ended 30 Sep 2026", "https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/pdf/press-release/2026/q4-oct-dec/october/press-release-september-2026.pdf", "Press release", "2026-10-17", "S1", "hdfc.bank.in"),
      editorial("HDFC Bank Q2 FY27 earnings call transcript (filed with NSE)", "https://nsearchives.nseindia.com/corporate/HDFCBANK_23102026224657_SEintimationTranscriptofearningscall17oct2026.pdf", "Earnings call transcript", "2026-10-23", "S2", "nseindia.com"),
      editorial("HDFC Bank Q2 FY27 earnings presentation", "https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/pdf/about-us/financial-results/2026-2027/quarter-2/q2fy27-earnings-presentation.pdf", "Investor presentation", "2026-10-17", "S3", "hdfc.bank.in"),
    ],
    generation: { mode: "editorial", notes: ["Featured example, written by hand from the three HDFC Bank documents listed.", "Both sides use only documents published by 23 Oct 2026 (the call was held on 17 Oct; its transcript was filed on 23 Oct)."] },
  },
  {
    id: "nyse-acn-2026-08-31",
    schema: 1,
    createdAt: "2026-11-28T10:00:00.000Z",
    debateDate: "2026-11-28",
    infoCutoff: "2026-10-01",
    company: { name: "Accenture plc", symbol: "ACN", exchange: "NYSE", exchangeName: "New York Stock Exchange", country: "United States", currency: "USD", source: "sec", irDomain: "accenture.com", cik: "0001467373" },
    sector: "it_services",
    featured: true,
    reportingPeriod: { label: "Q4 FY26", endDate: "2026-08-31" },
    nextPeriod: { label: "Q1 FY27", endDate: "2026-11-30" },
    question: "Will Accenture report a GAAP operating margin above 15.3% for Q1 FY27 (quarter ending 30 Nov 2026)?",
    settlementRule: "Compare the GAAP operating margin Accenture reports for Q1 FY27 with 15.3%, at one decimal place. Higher → Bull. Lower → Bear. Exactly 15.3% → Draw.",
    metric: { key: "operating_margin", label: "Operating margin", unit: "%", baseline: 15.3, decimals: 1, why: "Accenture states its GAAP operating margin in every quarterly release and guides it for the full year, to one decimal place." },
    facts: [
      { text: "Q4 FY26 GAAP operating margin was 15.3%, against 11.6% GAAP (15.1% adjusted) a year earlier.", citations: [{ sourceId: "S1", locator: "§ Q4 Operating Margin and Operating Income", quote: "compared with GAAP operating margin of 11.6%, and adjusted operating margin of 15.1%" }] },
      { text: "Full-year FY27 operating margin guidance is 15.9%–16.1%, 50–70 bps above FY26 GAAP.", citations: [{ sourceId: "S1", locator: "§ Full Year Fiscal 2027 Outlook", quote: "50 bps – 70 bps expansion over FY26 GAAP operating margin" }] },
      { text: "Q1 FY27 revenue guidance is $18.95 billion to $19.60 billion, assuming foreign exchange of about −1%.", citations: [{ sourceId: "S1", locator: "§ First Quarter Fiscal 2027 Outlook" }, { sourceId: "S2", locator: "p. 11", quote: "about negative 1%" }] },
    ],
    bull: {
      side: "bull", target: "> 15.3%",
      prediction: "GAAP operating margin comes in above 15.3% in Q1 FY27, on the path to a full-year 15.9%–16.1%.",
      evidence: [
        { headline: "The full-year guide sits well above Q4", text: "Management guided FY27 operating margin to 15.9%–16.1%. Q4's 15.3% is below the whole range, so most quarters must run higher to land there.", citations: [{ sourceId: "S1", locator: "§ Full Year Fiscal 2027 Outlook" }] },
        { headline: "Investments are already absorbed", text: "The CFO said investment spending mostly sits in gross margin, which held at 32.0% in Q4, while sales and marketing fell to 9.7% of revenue from 10.2%.", citations: [{ sourceId: "S2", locator: "p. 20", quote: "our investments are predominantly embedded in gross margin." }, { sourceId: "S2", locator: "p. 9" }] },
      ],
      rebuttal: { against: "lower pricing", text: "Q4 already absorbed the weaker pricing and still beat the prior year's adjusted margin by 20 bps.", citations: [{ sourceId: "S2", locator: "p. 10", quote: "a 20 basis point increase from adjusted operating margin in Q4 last year" }] },
    },
    bear: {
      side: "bear", target: "< 15.3%",
      prediction: "GAAP operating margin comes in below 15.3% in Q1 FY27, as weaker pricing and acquisition costs land before the full-year gains.",
      evidence: [
        { headline: "Pricing weakened in Q4", text: "Management said pricing was lower in many areas of the business in the fourth quarter.", citations: [{ sourceId: "S2", locator: "p. 15", quote: "in Q4, we saw lower pricing in many areas of our business." }] },
        { headline: "Heavy acquisition spending", text: "Accenture plans about $5 billion of acquisitions in FY27. The CFO said most such spending hits gross margin.", citations: [{ sourceId: "S2", locator: "p. 12" }, { sourceId: "S2", locator: "p. 20", quote: "the majority of that hits gross margin." }] },
      ],
      rebuttal: { against: "the full-year guide", text: "A full-year range says little about one quarter. Management itself warned that margins will vary from quarter to quarter, and Q1 also starts with a currency headwind.", citations: [{ sourceId: "S2", locator: "p. 11", quote: "We do expect to see variability in the quarters" }, { sourceId: "S2", locator: "p. 11", quote: "about negative 1%" }] },
    },
    sources: [
      editorial("Accenture Q4 and full-year fiscal 2026 results (Form 8-K, Exhibit 99.1)", "https://www.sec.gov/Archives/edgar/data/1467373/000146737326000037/q4fy26earnings8-kexhibit.htm", "Press release", "2026-10-01", "S1", "sec.gov"),
      editorial("Accenture Q4 fiscal 2026 earnings call transcript", "https://investor.accenture.com/~/media/Files/A/accenture-v4/investors/earnings-reports/2026/fourth-quarter-fiscal-2026-conference-call-transcript.pdf", "Earnings call transcript", "2026-10-01", "S2", "accenture.com"),
    ],
    generation: { mode: "editorial", notes: ["Featured example, written by hand from the two Accenture documents listed.", "Both sides use only documents published on 1 Oct 2026."] },
  },
);

export const FEATURED_OUTCOMES: Outcome[] = [
  {
    debateId: "nse-infy-2026-06-30",
    value: 21.0,
    display: "21.0%",
    period: { label: "Q2 FY27", endDate: "2026-09-30" },
    source: {
      id: "R1",
      title: "Infosys fact sheet: consolidated financial data, Q2 2026-27",
      url: `${Q2}/fact-sheet.pdf`,
      publisher: "infosys.com",
      docType: "Fact sheet",
      publishedDate: "2026-10-23",
      publishedDateBasis: "editor",
      official: true,
      readVia: "editor",
    },
    citation: { sourceId: "R1", locator: "p. 4, three-months income statement" },
    recordedAt: "2026-11-28T09:00:00.000Z",
    result: "bear",
    method: "editorial",
  },
];
