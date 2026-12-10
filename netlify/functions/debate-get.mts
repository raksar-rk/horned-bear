import type { Config, Context } from "@netlify/functions";
import { json } from "../lib/http";
import { view } from "../lib/repo";

export default async (_req: Request, context: Context) => {
  const id = context.params.id;
  const v = id ? await view(id) : null;
  if (!v) return json({ error: "Debate not found." }, 404);
  return json(v, 200, { "cache-control": "public, max-age=0, s-maxage=30" });
};
export const config: Config = { path: "/api/d/:id" };
