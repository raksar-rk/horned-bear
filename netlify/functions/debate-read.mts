import type { Config } from "@netlify/functions";
import type { Candidate, ReadResponse } from "../../shared/types";
import { json } from "../lib/http";
import { readCandidate } from "../lib/read";
import { store } from "../lib/store";

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const { jobId, index } = (await req.json().catch(() => ({}))) as { jobId?: string; index?: number };
  if (!jobId || typeof index !== "number") return json({ error: "jobId and index required" }, 400);
  const kv = store();
  const job = await kv.get<{ candidates: Candidate[] }>(`jobs/${jobId}`);
  const c = job?.candidates[index];
  if (!c) return json({ error: "Unknown job or document." }, 404);
  try {
    const doc = await readCandidate(c, 8000);
    await kv.set(`jobs/${jobId}/doc-${index}`, doc);
    return json({ ok: true, url: c.url, title: c.title, pages: doc.totalPages ?? doc.units.length, via: doc.readVia } satisfies ReadResponse);
  } catch (e) {
    await kv.set(`jobs/${jobId}/doc-${index}`, { failed: (e as Error).message, url: c.url });
    return json({ ok: false, url: c.url, title: c.title, error: (e as Error).message } satisfies ReadResponse);
  }
};
export const config: Config = { path: "/api/debate/read" };
