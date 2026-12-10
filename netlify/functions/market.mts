import type { Config } from "@netlify/functions";
import { cleanListing } from "../lib/guard";
import { json } from "../lib/http";
import { marketSnapshot } from "../lib/market";
import { companyNews } from "../lib/news";

// POST { listing, news?: boolean } → { market, news }
export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = (await req.json().catch(() => ({}))) as { listing?: unknown; news?: boolean };
  const listing = cleanListing(body.listing);
  if (!listing) return json({ error: "listing required" }, 400);
  const [m, n] = await Promise.all([marketSnapshot(listing), body.news === false ? Promise.resolve({ items: [] }) : companyNews(listing)]);
  return json({ market: m.snap, marketNote: m.note, news: n.items, newsNote: (n as { note?: string }).note }, 200, { "cache-control": "public, max-age=0, s-maxage=600" });
};
export const config: Config = { path: "/api/market" };
