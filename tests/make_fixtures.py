"""Builds the PDF fixtures used by tests/run-tests.ts.

The Infosys BSE fixtures restate figures from Infosys's real Q2 FY27 documents
(23 Oct 2026) so the parser is tested on a realistic layout. "Contoso Analytics"
and "Kaveri Bank" are invented companies, used only in tests.
Run: python3 tests/make_fixtures.py
"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(OUT, exist_ok=True)


def pdf(name, pages, title="fixture"):
    c = canvas.Canvas(os.path.join(OUT, name), pagesize=A4)
    c.setTitle(title)
    c.setCreator("fixture")
    for lines in pages:
        y = 800
        for line in lines:
            c.setFont("Helvetica", 10)
            c.drawString(40, y, line)
            y -= 16
        c.showPage()
    c.save()


pdf("infy-q2-press-release.pdf", [
    [
        "Infosys Limited",
        "Bengaluru, India - October 23, 2026",
        "Infosys announces results for the quarter ended September 30, 2026",
        "Q2 FY27 key highlights",
        "Revenues in CC terms grew by 1.5% YoY and 1.2% QoQ",
        "Reported revenues at $5,145 million, growth of 1.3% YoY",
        "Operating margin was stable at 21.0%",
        "TCV of large deal wins was $5.2 billion, with 62% net new",
        "FCF at $928 million, decline of 15.7% YoY",
        "Operating margin for H1 was at 21.0%.",
        "Guidance for FY 27:",
        "Revenue growth of 1%-2% in constant currency",
        "Operating margin of 20%-22%",
        "\"We delivered operating margins of 21.0% in Q2 amidst heightened volatility. Focus on cost",
        "and operational efficiency measures while making the required investments, have led to stable margins,\"",
        "said Jayesh Sanghrajka, Chief Financial Officer.",
    ],
    [
        "Safe Harbor",
        "Certain statements in this release are forward-looking statements that involve risks and uncertainties.",
        "About Infosys: Over 325,000 of our people work to amplify human potential.",
    ],
], "Infosys Q2 FY27 press release")

pdf("infy-q2-fact-sheet.pdf", [
    ["Fact Sheet - Consolidated Financial Data, Second Quarter, Fiscal 2027", "Revenues by Business Segments", "Financial Services 28.0 2.3 2.1"],
    [
        "Effort & Utilization - Consolidated IT Services",
        "Quarter ended Sep 30, 2026 Jun 30, 2026 Sep 30, 2025",
        "Utilization (excluding trainees) 85.4 84.9 85.1",
        "Employee Metrics",
        "Voluntary attrition % (LTM - IT Services) 12.7 13.0 14.3",
    ],
    ["Consolidated statement of Comprehensive Income for the six months ended Sep 30, 2026 Sep 30, 2025", "Operating margin % 21.0 20.9"],
    [
        "Consolidated statement of Comprehensive Income for the three months ended",
        "Sep 30, 2026 Jun 30, 2026 Sep 30, 2025",
        "Revenues 5,145 5,082 5,076",
        "Operating margin % 21.0 21.1 21.0",
    ],
], "Infosys fact sheet Q2 FY27")

call = [[f"Infosys Q2 FY27 earnings conference call, October 23, 2026 - page {i}"] for i in range(1, 14)]
call[4] += ["Jayesh Sanghrajka: Operating margin declined 0.1% sequentially for the quarter ended September 30, 2026.",
            "Post-sales customer support had an impact of 70 bps and one extra month of acquisitions cost 20 bps."]
call[5] += ["We rolled out compensation hikes to most of our employees effective October '26.",
            "Project Maximus contributed 20 bps and higher working days added 20 bps."]
call[7] += ["H2 margins will be impacted by compensation hikes, softer revenue seasonality.",
            "These will be partly offset by initiatives under Project Maximus.",
            "We are revising our revenue guidance to 1% to 2% in constant currency."]
call[8] += ["If you are able to bring the subcontractor down by 1%, that is roughly 15 to 20 bps of margin."]
call[11] += ["We are entering the seasonally weaker part of the year. There will be furloughs that will impact the H2."]
call[12] += ["The acquisition will have 50 bps impact on our margins overall for the year."]
pdf("infy-q2-earnings-call.pdf", call, "Infosys Q2 FY27 earnings call transcript")

# Invented Indian bank (tests the NIM path)
pdf("kaveri-q2-results.pdf", [
    [
        "Kaveri Bank Limited",
        "Chennai, November 4, 2026",
        "Financial results for the quarter ended September 30, 2026",
        "Net interest margin stood at 3.42% for the quarter, down 6 bps quarter-on-quarter.",
        "Net interest income grew 9.1% year-on-year.",
        "Advances grew 14.2% year-on-year and deposits grew 12.8% year-on-year.",
        "CASA ratio improved to 38.1% from 37.4% in the previous quarter.",
        "Cost of deposits declined 8 bps sequentially as high-cost bulk deposits matured.",
        "The repo rate cut in August will reprice our external-benchmark linked loans in the coming quarter.",
        "Slippages rose to 1.9% annualised, and credit cost was higher at 0.62%.",
        "Management expects NIM in the range of 3.35%-3.50% for FY27.",
    ],
], "Kaveri Bank Q2 FY27 results")
print("fixtures written to", OUT)
