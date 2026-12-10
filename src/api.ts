import type { ArchiveEntry, ComposeResponse, DebateView, Listing, Outcome, ReadResponse, StartResponse } from "../shared/types";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  let body: unknown = null;
  try { body = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new Error((body as { error?: string })?.error ?? `Request failed (${r.status}).`);
  return body as T;
}
const post = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  search: (q: string) => call<{ listings: Listing[]; notes: string[] }>(`/api/search?q=${encodeURIComponent(q)}`),
  start: (listing: Listing, refresh = false) => call<StartResponse>("/api/debate/start", post({ listing, refresh })),
  read: (jobId: string, index: number) => call<ReadResponse>("/api/debate/read", post({ jobId, index })),
  compose: (jobId: string) => call<ComposeResponse>("/api/debate/compose", post({ jobId })),
  debate: (id: string) => call<DebateView>(`/api/d/${encodeURIComponent(id)}`),
  vote: (id: string, side: "bull" | "bear", voter: string) => call<{ votes: { bull: number; bear: number } }>(`/api/d/${encodeURIComponent(id)}/vote`, post({ side, voter })),
  results: (id: string) => call<{ outcome: Outcome | null; note: string }>(`/api/d/${encodeURIComponent(id)}/results`, { method: "POST" }),
  archive: () => call<ArchiveEntry[]>("/api/archive"),
  health: () => call<{ alphaVantage: boolean; tavily: boolean; eodhd: boolean; marketstack: boolean; sec: boolean; ai: string | false; refreshDays: number }>("/api/health"),
  linkcheck: (id: string) => call<{ results: { url: string; status: number; ok: boolean; error?: string }[] }>(`/api/linkcheck?id=${encodeURIComponent(id)}`),
};

/** Browser storage is a convenience only; every call is guarded. */
export const local = {
  get(key: string): string | null { try { return window.localStorage.getItem(key); } catch { return null; } },
  set(key: string, v: string) { try { window.localStorage.setItem(key, v); } catch { /* private mode */ } },
  voter(): string {
    let id = local.get("bb.voter");
    if (!id) { id = (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)); local.set("bb.voter", id); }
    return id;
  },
};

/** Run the three generation steps; report progress as it goes. */
export async function generate(listing: Listing, onStep: (s: Step) => void, refresh = false): Promise<{ debateId?: string; report?: StartResponse["report"] }> {
  onStep({ kind: "searching" });
  const s = await api.start(listing, refresh);
  if (s.kind === "cached") { onStep({ kind: "cached", notes: s.notes }); return { debateId: s.debateId }; }
  if (s.kind === "insufficient") return { report: s.report };
  const docs = s.candidates ?? [];
  onStep({ kind: "found", docs: docs.map((d) => ({ title: d.title, url: d.url, docType: d.docType, date: d.publishedDate })) });
  for (let i = 0; i < docs.length; i++) {
    onStep({ kind: "reading", index: i });
    const r = await api.read(s.jobId!, i).catch((e) => ({ ok: false, error: (e as Error).message }) as ReadResponse);
    onStep({ kind: "read", index: i, ok: r.ok, detail: r.ok ? `${r.pages ?? "?"} ${r.via === "direct PDF" ? "pages" : "sections"} read` : r.error ?? "could not open" });
  }
  onStep({ kind: "writing" });
  const c = await api.compose(s.jobId!);
  if (c.kind === "insufficient") return { report: c.report };
  return { debateId: c.debateId };
}

export type Step =
  | { kind: "searching" }
  | { kind: "cached"; notes?: string[] }
  | { kind: "found"; docs: { title: string; url: string; docType: string; date?: string }[] }
  | { kind: "reading"; index: number }
  | { kind: "read"; index: number; ok: boolean; detail: string }
  | { kind: "writing" };

export function citeHref(url: string, locator: string): string {
  const m = locator.match(/^p\. (\d+)/);
  return m && /\.pdf($|\?)/i.test(url) ? `${url}#page=${m[1]}` : url;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(iso?: string): string {
  if (!iso) return "date not shown";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MON[m - 1]} ${y}`;
}
