// Ticker tape: every debated company with its last saved weekly close (cache only, no API calls).
import type { Config } from "@netlify/functions";
import { json } from "../lib/http";
import { archive, getDebate } from "../lib/repo";
import { marketSnapshot } from "../lib/market";

export default async () => {
  const entries = await archive();
  const uniq = entries.filter((e, i, a) => a.findIndex((x) => x.exchange === e.exchange && x.symbol === e.symbol) === i);
  const rows = await Promise.all(uniq.map(async (e) => {
    const d = await getDebate(e.id);
    const { snap } = d ? await marketSnapshot(d.company, { cachedOnly: true }) : { snap: null };
    return { id: e.id, exchange: e.exchange, symbol: e.symbol, company: e.company, status: e.status, result: e.result, last: snap?.last ?? null, change1w: snap?.change1w ?? null, currency: d?.company.currency ?? "", asOf: snap?.asOf ?? null };
  }));
  return json(rows, 200, { "cache-control": "public, max-age=0, s-maxage=300" });
};
export const config: Config = { path: "/api/tape" };
