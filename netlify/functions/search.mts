import type { Config } from "@netlify/functions";
import { lookup } from "../lib/lookup";
import { json } from "../lib/http";

export default async (req: Request) => {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    return json(await lookup(q));
  } catch (e) {
    return json({ listings: [], notes: [`Lookup failed: ${(e as Error).message}`] }, 500);
  }
};
export const config: Config = { path: "/api/search" };
