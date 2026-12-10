export default function Method() {
  return (
    <main id="main" className="wrap" style={{ paddingTop: "2.5rem" }}>
      <div className="prose">
        <h1 className="h2" style={{ fontSize: "var(--s4)" }}>How a debate is built</h1>
        <p>Each debate asks one question that the company's next results will answer. Both sides argue from the same documents, and every figure links to the page it came from.</p>

        <h2>Where the documents come from</h2>
        <p>When you press Generate, the site's server searches the web at that moment. It looks first at the company's investor-relations site and at stock-exchange filing portals (BSE, NSE, LSE and others). For US-listed companies it also checks SEC EDGAR for the latest earnings release (Form 8-K, Exhibit 99.1) and the quarterly report (10-Q). News sites and data aggregators can show up in the search, but they are never used as evidence.</p>
        <p>The server opens each document itself. PDFs keep their page numbers, so citations read “p. 4”. Web pages are cited by section heading. If a company site blocks the server, the text is fetched through the search provider instead, and the citation says so.</p>

        <h2>Choosing the question</h2>
        <p>The site picks a measure the company reports in the same way every period: net interest margin for banks, and operating margin (or EBIT, EBITDA or gross margin if that is what the company headlines) for most other companies. The question is always whether the next reported figure will be higher than the latest one. It is compared at the precision the company reports, and an unchanged figure is a draw.</p>

        <h2>Fairness rules</h2>
        <ul>
          <li>Three agreed facts come first: the latest figure, a comparison point, and guidance or another disclosed figure.</li>
          <li>Each side gets one prediction, two pieces of evidence and one rebuttal aimed at the other side's strongest point.</li>
          <li>Both sides use only documents published on or before the date shown on the debate.</li>
          <li>If a fair debate is not possible, for example because there is no official document or no consistently reported margin, the site shows what it found and what is missing instead of guessing.</li>
        </ul>

        <h2>Rules first, AI optional</h2>
        <p>Without an AI key, debates are written by rules. Facts and quotes are copied word for word from the documents, and each piece of evidence pairs a quoted disclosure with a short, standard explanation of why that kind of disclosure matters. With an AI key, the AI may only reword and choose among the same quoted disclosures. Its draft is rejected if it cites anything else or adds a number that is not in the sources.</p>

        <h2>Saving and settling</h2>
        <p>Debates are saved by company, exchange and reporting period. Searching again opens the saved debate rather than paying for a new search. A daily job looks for each open debate's next result. When it finds one, it records the figure and its source next to the debate. The original arguments are never edited.</p>

        <h2>Limits</h2>
        <p>Automatic extraction can miss a figure presented only in a chart or an unusual table, and some company sites block automated access. Always open the cited page before relying on a number. This site is not investment advice.</p>
      </div>
    </main>
  );
}
