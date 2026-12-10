import type { Config } from "@netlify/functions";
import { json } from "../lib/http";
import { archive } from "../lib/repo";

export default async () => json(await archive(), 200, { "cache-control": "public, max-age=0, s-maxage=60" });
export const config: Config = { path: "/api/archive" };
