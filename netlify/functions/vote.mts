import type { Config, Context } from "@netlify/functions";
import { createHash } from "node:crypto";
import { json } from "../lib/http";
import { castVote, getDebate, votes } from "../lib/repo";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const id = context.params.id;
  const { side, voter } = (await req.json().catch(() => ({}))) as { side?: string; voter?: string };
  if (side !== "bull" && side !== "bear") return json({ error: "side must be bull or bear" }, 400);
  if (!voter || voter.length < 8 || voter.length > 64) return json({ error: "voter id required" }, 400);
  if (!id || !(await getDebate(id))) return json({ error: "Debate not found." }, 404);
  const hashed = createHash("sha256").update(`${voter}|${context.ip ?? ""}`).digest("hex").slice(0, 24);
  await castVote(id, side, hashed);
  return json({ ok: true, votes: await votes(id) });
};
export const config: Config = { path: "/api/d/:id/vote" };
