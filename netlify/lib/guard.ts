import type { Listing } from "../../shared/types";
import { store } from "./store";

export function cleanListing(x: unknown): Listing | null {
  if (!x || typeof x !== "object") return null;
  const l = x as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);
  const name = str(l.name, 140), symbol = str(l.symbol, 24), exchange = str(l.exchange, 16);
  if (!name || !symbol || !exchange) return null;
  const src = l.source === "curated" || l.source === "alphavantage" || l.source === "sec" ? l.source : "alphavantage";
  return {
    name, symbol, exchange,
    exchangeName: str(l.exchangeName, 80) ?? exchange,
    country: str(l.country, 60) ?? "",
    currency: str(l.currency, 8) ?? "",
    source: src,
    irDomain: str(l.irDomain, 80) ?? undefined,
    cik: typeof l.cik === "string" && /^\d{10}$/.test(l.cik) ? l.cik : undefined,
  };
}

/** Caps new generations per day so a traffic spike cannot burn the free API quotas. */
export async function takeGenerationSlot(): Promise<boolean> {
  const max = Number(process.env.MAX_GENERATIONS_PER_DAY || 60);
  const day = new Date().toISOString().slice(0, 10);
  const kv = store();
  const used = (await kv.list(`rate/${day}/`)).length;
  if (used >= max) return false;
  await kv.set(`rate/${day}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 1);
  return true;
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
