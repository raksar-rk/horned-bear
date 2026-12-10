// Thin fetch wrapper: timeouts, a browser-like UA for company sites, and a
// hook so tests can replace the network with recorded fixtures.

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
let override: FetchLike | null = null;
export function setFetchOverride(f: FetchLike | null) { override = f; }

export const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 BullVsBear/1.0";

export async function httpFetch(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 8000, ...rest } = init;
  const f: FetchLike = override ?? ((u, i) => fetch(u, i));
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await f(url, { ...rest, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function getJSON<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const r = await httpFetch(url, init);
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
  return (await r.json()) as T;
}

export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
