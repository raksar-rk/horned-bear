// Open and read one document. PDFs keep their page numbers so every claim can
// cite "p. N". HTML is split at headings and cited by section. If a company site
// blocks server requests, fall back to the search provider's extract endpoint.
import { extractText, getDocumentProxy, getMeta } from "unpdf";
import type { Candidate, SourceDoc } from "../../shared/types";
import { env } from "./env";
import { BROWSER_UA, getJSON, httpFetch } from "./http";

export interface ReadDoc {
  url: string;
  title: string;
  docType: SourceDoc["docType"];
  official: boolean;
  /** One entry per page (PDF) or per section (HTML / extract). */
  units: { locator: string; text: string }[];
  totalPages?: number;
  readVia: SourceDoc["readVia"];
  metaDate?: string; // from PDF metadata
  searchDate?: string; // from search index / filing date
  dateBasis?: SourceDoc["publishedDateBasis"];
}

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_UNIT_CHARS = 14000;
const MAX_PAGES = 70;

function clean(s: string) {
  return s.replace(/ /g, " ").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

function pdfDate(s?: string): string | undefined {
  const m = s?.match(/D:(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
}

const NAMED: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", bull: "•", hellip: "…", reg: "®", trade: "™", copy: "©" };
export function decodeEntities(x: string): string {
  return x
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? " ");
}

export function htmlToUnits(html: string): { locator: string; text: string }[] {
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|table|section|h[1-6])>/gi, "\n")
    .replace(/<(td|th)[^>]*>/gi, " | ");
  const parts = body.split(/<h[1-4][^>]*>/i);
  const units: { locator: string; text: string }[] = [];
  parts.forEach((part, i) => {
    let heading = "";
    let rest = part;
    const close = part.search(/<\/h[1-4]>/i);
    if (i > 0 && close >= 0) { heading = part.slice(0, close); rest = part.slice(close); }
    const strip = (x: string) => clean(decodeEntities(x.replace(/<[^>]+>/g, " ")));
    const h = strip(heading).slice(0, 80);
    const text = strip(rest);
    if (text.length < 40) return;
    // Long sections are split so a citation still points somewhere findable.
    for (let k = 0; k < text.length; k += MAX_UNIT_CHARS) {
      const n = Math.floor(k / MAX_UNIT_CHARS) + 1;
      units.push({ locator: h ? `§ ${h}${n > 1 ? ` (part ${n})` : ""}` : `section ${units.length + 1}`, text: text.slice(k, k + MAX_UNIT_CHARS) });
    }
  });
  return units;
}

async function tavilyExtract(url: string): Promise<{ locator: string; text: string }[] | null> {
  if (!env.tavilyKey) return null;
  const r = await getJSON<{ results: { url: string; raw_content: string }[] }>("https://api.tavily.com/extract", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.tavilyKey}` },
    body: JSON.stringify({ urls: [url], extract_depth: "advanced", format: "text" }),
    timeoutMs: 9000,
  });
  const raw = r.results?.[0]?.raw_content;
  if (!raw) return null;
  const text = clean(decodeEntities(raw));
  const units: { locator: string; text: string }[] = [];
  for (let i = 0; i < text.length && units.length < 40; i += 4000) units.push({ locator: `extract part ${units.length + 1}`, text: text.slice(i, i + 4000) });
  return units;
}

export async function readCandidate(c: Candidate, budgetMs = 8000): Promise<ReadDoc> {
  const base = { url: c.url, title: c.title, docType: c.docType, official: c.official, searchDate: c.publishedDate,
    dateBasis: (c.via === "sec" ? "SEC filing date" : "search index") as SourceDoc["publishedDateBasis"] };
  const headers: Record<string, string> = { "User-Agent": c.via === "sec" && env.secUserAgent ? env.secUserAgent : BROWSER_UA, Accept: "application/pdf,text/html;q=0.9,*/*;q=0.5" };
  let directError = "";
  try {
    const r = await httpFetch(c.url, { headers, timeoutMs: Math.min(budgetMs, 7000), redirect: "follow" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const type = r.headers.get("content-type") || "";
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new Error("document too large");
    const isPdf = type.includes("pdf") || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46);
    if (isPdf) {
      const pdf = await getDocumentProxy(buf);
      const { totalPages, text } = await extractText(pdf, { mergePages: false });
      let metaDate: string | undefined;
      try { const m = await getMeta(pdf); metaDate = pdfDate((m.info as unknown as Record<string, string>)?.CreationDate); } catch { /* ignore */ }
      const units = text.slice(0, MAX_PAGES).map((t, i) => ({ locator: `p. ${i + 1}`, text: clean(t).slice(0, MAX_UNIT_CHARS) }));
      return { ...base, units, totalPages, readVia: "direct PDF", metaDate };
    }
    const html = new TextDecoder().decode(buf);
    const units = htmlToUnits(html);
    if (units.length) return { ...base, units, readVia: "direct HTML" };
    throw new Error("no readable text");
  } catch (e) {
    directError = (e as Error).message;
  }
  try {
    const units = await tavilyExtract(c.url);
    if (units?.length) return { ...base, units, readVia: "search-provider extract" };
  } catch { /* fall through */ }
  throw new Error(`Could not open document (${directError})`);
}
