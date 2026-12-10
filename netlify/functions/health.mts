import type { Config } from "@netlify/functions";
import { aiEnabled, env } from "../lib/env";
import { json } from "../lib/http";

export default async () => json({
  alphaVantage: Boolean(env.alphaVantageKey),
  tavily: Boolean(env.tavilyKey),
  eodhd: Boolean(env.eodhdKey),
  marketstack: Boolean(env.marketstackKey),
  sec: Boolean(env.secUserAgent),
  ai: aiEnabled() ? env.aiProvider : false,
  refreshDays: env.refreshDays,
});
export const config: Config = { path: "/api/health" };
