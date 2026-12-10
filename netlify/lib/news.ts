// Recent news headlines for a company (Tavily news search, cached 6 hours).
// Shown for context only; news is never used as evidence in a debate.
import type { Listing } from "../../shared/types";
import { env } from "./env";
import { hostOf } from "./http";
import { nameTokens, tavilySearch } from "./discover";

const INDEX_PAGE = /\blatest news\b|\bnews (and|&)? ?(announcements?|updates|corporate filings)\b|\bnews, corporate\b|\(\w{1,6}\) news\b|^[\w.&' -]{2,40} news\s*[-–—|,]/i;
const QUOTE_PAGE = /(share|stock) price( today| live|,)|stock price,|\bquote\b|\bfinancials\b|forecast and insights|price history|live (nse|bse)|\bon instagram\b|stock (chart|analysis)$|\(\w+\) stock$|market cap(italization)? (today|history)/i;
const SOCIAL = ["instagram.com", "facebook.com", "x.com", "twitter.com", "youtube.com", "linkedin.com", "reddit.com", "tiktok.com", "threads.net", "shortablestocks.com", "stocktwits.com"];

export interface NewsItem { title: string; url: string; source: string; date?: string; snippet: string }

export async function companyNews(l: Listing): Promise<{ items: NewsItem[]; note?: string }> {
  if (!env.tavilyKey) return { items: [], note: "News needs TAVILY_API_KEY." };
  const name = l.name.replace(/\s*\(ADS\)\s*/, "").replace(/,?\s+(Limited|Ltd\.?|Inc\.?|plc|Corp\.?|Corporation)$/i, "");
  try {
    const rows = await tavilySearch(`${name} company news`, { topic: "news", time_range: "month", max_results: 15 });
    const toks = nameTokens(name);
    const seen = new Set<string>();
    const items = rows
      .filter((r) => toks.some((t) => `${r.title} ${r.content}`.toLowerCase().includes(t)))
      // Keep real headlines: drop quote pages, social posts and data listings.
      .filter((r) => r.title.trim().length >= 25 && hostOf(r.url) !== "tavily.com")
      .filter((r) => !QUOTE_PAGE.test(r.title) && !INDEX_PAGE.test(r.title) && !SOCIAL.some((h) => hostOf(r.url) === h || hostOf(r.url).endsWith("." + h)))
      .filter((r) => { const k = r.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((r) => {
        const t = r.published_date ? Date.parse(r.published_date) : NaN;
        return { title: r.title, url: r.url, source: hostOf(r.url), date: Number.isNaN(t) ? undefined : new Date(t).toISOString().slice(0, 10), snippet: (r.content || "").replace(/\s+/g, " ").slice(0, 180) };
      })
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .slice(0, 6);
    return { items };
  } catch (e) {
    return { items: [], note: `News search failed (${(e as Error).message}).` };
  }
}
