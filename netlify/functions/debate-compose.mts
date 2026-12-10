import type { Config } from "@netlify/functions";
import type { Candidate, ComposeResponse, Listing } from "../../shared/types";
import { companyKey } from "../../shared/types";
import { aiRewrite } from "../lib/ai";
import { analyze } from "../lib/analyze";
import { json } from "../lib/http";
import type { ReadDoc } from "../lib/read";
import { getDebate, saveDebate, saveInsufficient, setCompanyLatest } from "../lib/repo";
import { store } from "../lib/store";

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const { jobId } = (await req.json().catch(() => ({}))) as { jobId?: string };
  const kv = store();
  const job = jobId ? await kv.get<{ listing: Listing; candidates: Candidate[]; notes: string[]; previous?: string }>(`jobs/${jobId}`) : null;
  if (!job) return json({ error: "Unknown job." }, 404);
  const docs: ReadDoc[] = [];
  const failed: string[] = [];
  for (let i = 0; i < job.candidates.length; i++) {
    const d = await kv.get<ReadDoc & { failed?: string }>(`jobs/${jobId}/doc-${i}`);
    if (d && !d.failed) docs.push(d);
    else failed.push(`${job.candidates[i].url}: ${d?.failed ?? "not read"}`);
  }
  const key = companyKey(job.listing);
  const today = new Date().toISOString().slice(0, 10);
  const result = analyze({ listing: job.listing, docs, today });
  if (result.kind === "insufficient") {
    result.missing.push(...failed.map((f) => `Could not open: ${f}`));
    await saveInsufficient(key, result);
    if (job.previous) return json({ kind: "debate", debateId: job.previous, reused: true } satisfies ComposeResponse);
    return json({ kind: "insufficient", report: result } satisfies ComposeResponse);
  }
  // Same company + exchange + period already debated → keep the original.
  if (await getDebate(result.debate.id)) {
    await setCompanyLatest(key, result.debate.id);
    return json({ kind: "debate", debateId: result.debate.id, reused: true } satisfies ComposeResponse);
  }
  const { debate, note } = await aiRewrite(result);
  if (note) debate.generation.notes.push(note);
  if (failed.length) debate.generation.notes.push(`${failed.length} document(s) could not be opened and were not used.`);
  const created = await saveDebate(debate);
  await setCompanyLatest(key, debate.id);
  return json({ kind: "debate", debateId: debate.id, reused: !created } satisfies ComposeResponse);
};
export const config: Config = { path: "/api/debate/compose" };
