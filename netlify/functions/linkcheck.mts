// Confirms every source link of a debate still opens (used by the Status page).
import type { Config } from "@netlify/functions";
import { env } from "../lib/env";
import { BROWSER_UA, hostOf, httpFetch, json } from "../lib/http";
import { getDebate, getOutcome } from "../lib/repo";

export default async (req: Request) => {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const d = await getDebate(id);
  if (!d) return json({ error: "Debate not found." }, 404);
  const o = await getOutcome(id);
  const urls = [...d.sources.map((s) => s.url), ...(o ? [o.source.url] : [])].slice(0, 10);
  const results = await Promise.all(urls.map(async (url) => {
    // SEC requires automated clients to send a contact User-Agent instead of a browser one.
    const ua = hostOf(url).endsWith("sec.gov") && env.secUserAgent ? env.secUserAgent : BROWSER_UA;
    try {
      let r = await httpFetch(url, { method: "HEAD", headers: { "User-Agent": ua }, timeoutMs: 6000, redirect: "follow" });
      if (r.status === 405 || r.status === 403) r = await httpFetch(url, { method: "GET", headers: { "User-Agent": ua, Range: "bytes=0-1023" }, timeoutMs: 6000, redirect: "follow" });
      return { url, status: r.status, ok: r.ok || r.status === 206 };
    } catch (e) { return { url, status: 0, ok: false, error: (e as Error).message }; }
  }));
  return json({ id, results });
};
export const config: Config = { path: "/api/linkcheck" };
