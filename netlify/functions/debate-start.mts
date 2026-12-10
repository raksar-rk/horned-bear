import type { Config } from "@netlify/functions";
import type { InsufficientReport, StartResponse } from "../../shared/types";
import { companyKey } from "../../shared/types";
import { discover } from "../lib/discover";
import { env } from "../lib/env";
import { cleanListing, newId, takeGenerationSlot } from "../lib/guard";
import { json } from "../lib/http";
import { companyLatest, getDebate, getInsufficient, saveInsufficient } from "../lib/repo";
import { store } from "../lib/store";

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = (await req.json().catch(() => ({}))) as { listing?: unknown; refresh?: boolean };
  const listing = cleanListing(body.listing);
  if (!listing) return json({ error: "Pick a listing first." }, 400);
  const key = companyKey(listing);

  // 1. Reuse: a debate for this listing checked recently.
  const latest = await companyLatest(key);
  const fresh = latest && Date.now() - Date.parse(latest.checkedAt) < env.refreshDays * 864e5;
  if (latest && fresh && !body.refresh && (await getDebate(latest.debateId))) {
    return json({ kind: "cached", debateId: latest.debateId } satisfies StartResponse);
  }
  const prevInsufficient = await getInsufficient(key);
  if (!latest && prevInsufficient && !body.refresh && Date.now() - Date.parse(prevInsufficient.checkedAt) < 864e5) {
    return json({ kind: "insufficient", report: prevInsufficient } satisfies StartResponse);
  }
  if (!(await takeGenerationSlot())) {
    if (latest) return json({ kind: "cached", debateId: latest.debateId, notes: ["Daily search limit reached; showing the saved debate."] } satisfies StartResponse);
    return json({ error: "The site has reached today's limit for new research. Please try again tomorrow." }, 429);
  }

  // 2. Search the web for this company's latest official documents.
  const { candidates, considered, notes } = await discover(listing);
  if (!candidates.length) {
    const report: InsufficientReport = {
      kind: "insufficient", company: listing, checkedAt: new Date().toISOString(),
      sources: considered.slice(0, 8).map((c, i) => ({
        id: `C${i + 1}`, title: c.title, url: c.url, publisher: new URL(c.url).hostname.replace(/^www\./, ""),
        docType: c.docType, publishedDate: c.publishedDate, publishedDateBasis: c.publishedDate ? "search index" : undefined,
        official: c.official, readVia: "search-provider extract",
      })),
      found: considered.length ? [`${considered.length} web result(s) found, but none from an official source.`] : [],
      missing: ["An official earnings release, investor presentation, or exchange/regulatory filing for the latest period.", ...notes],
    };
    await saveInsufficient(key, report);
    if (latest) return json({ kind: "cached", debateId: latest.debateId, notes: ["No newer official documents found; showing the saved debate."] } satisfies StartResponse);
    return json({ kind: "insufficient", report } satisfies StartResponse);
  }
  const jobId = newId();
  await store().set(`jobs/${jobId}`, { listing, candidates, notes, createdAt: new Date().toISOString(), previous: latest?.debateId });
  return json({ kind: "job", jobId, candidates, toRead: candidates.length, notes } satisfies StartResponse);
};
export const config: Config = { path: "/api/debate/start" };
