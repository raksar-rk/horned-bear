// Daily: refresh saved share prices for debated companies (keeps the ticker tape current
// within Alpha Vantage's free 25-requests-a-day limit).
import type { Config } from "@netlify/functions";
import { archive, getDebate } from "../lib/repo";
import { marketSnapshot } from "../lib/market";

export default async () => {
  const started = Date.now();
  const entries = await archive();
  const uniq = entries.filter((e, i, a) => a.findIndex((x) => x.exchange === e.exchange && x.symbol === e.symbol) === i).slice(0, 10);
  for (const e of uniq) {
    if (Date.now() - started > 24000) break;
    const d = await getDebate(e.id);
    if (d) { try { await marketSnapshot(d.company); } catch { /* next */ } await new Promise((ok) => setTimeout(ok, 1200)); }
  }
};
export const config: Config = { schedule: "@daily" };
