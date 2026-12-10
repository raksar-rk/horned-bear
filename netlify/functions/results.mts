import type { Config, Context } from "@netlify/functions";
import { json } from "../lib/http";
import { getDebate } from "../lib/repo";
import { checkResults } from "../lib/settle";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const d = context.params.id ? await getDebate(context.params.id) : null;
  if (!d) return json({ error: "Debate not found." }, 404);
  const r = await checkResults(d, { deadlineMs: 8500 });
  return json(r);
};
export const config: Config = { path: "/api/d/:id/results" };
