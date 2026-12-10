// All secrets live in Netlify environment variables (server side only).
export const env = {
  get alphaVantageKey() { return process.env.ALPHA_VANTAGE_API_KEY || ""; },
  get tavilyKey() { return process.env.TAVILY_API_KEY || ""; },
  get eodhdKey() { return process.env.EODHD_API_KEY || ""; },
  get marketstackKey() { return process.env.MARKETSTACK_API_KEY || ""; },
  /** SEC asks automated clients to identify themselves: "Your Name your@email.com". */
  get secUserAgent() { return process.env.SEC_USER_AGENT || ""; },
  get aiProvider() { return (process.env.AI_PROVIDER || "").toLowerCase(); }, // "anthropic" | "openai" | ""
  get aiKey() { return process.env.AI_API_KEY || ""; },
  get aiModel() { return process.env.AI_MODEL || ""; },
  get aiBaseUrl() { return process.env.AI_BASE_URL || ""; },
  get adminToken() { return process.env.ADMIN_TOKEN || ""; },
  /** Days before a company is searched again for a newer filing. */
  get refreshDays() { return Number(process.env.REFRESH_DAYS || 7); },
};

export function aiEnabled(): boolean {
  return Boolean(env.aiProvider && env.aiKey);
}
