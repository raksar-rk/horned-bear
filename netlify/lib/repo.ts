// Storage layout (Netlify Blobs keys):
//   debates/<id>              Debate (written once, never overwritten)
//   outcomes/<id>             Outcome (written once when results arrive)
//   votes/<id>/<side>/<voter> one key per vote → counts survive concurrent writes
//   company/<exchange-symbol> { debateId, checkedAt } latest debate per listing
//   insufficient/<exchange-symbol> last "not enough evidence" report
//   checks/<id>               { at } last results check (rate limit)
//   jobs/<jobId>, jobs/<jobId>/doc-<n>  in-progress generation
import type { ArchiveEntry, Debate, DebateView, InsufficientReport, Outcome, Side } from "../../shared/types";
import { FEATURED_DEBATES, FEATURED_OUTCOMES } from "../../shared/featured";
import { store } from "./store";

let seeded = false;
async function seed() {
  if (seeded) return;
  const kv = store();
  for (const d of FEATURED_DEBATES) {
    await kv.set(`debates/${d.id}`, d, { onlyIfNew: true });
    const ck = `company/${d.id.replace(/-\d{4}-\d{2}-\d{2}$/, "")}`;
    const cur = await kv.get<{ debateId: string }>(ck);
    if (!cur || cur.debateId < d.id) await kv.set(ck, { debateId: d.id, checkedAt: d.createdAt });
  }
  for (const o of FEATURED_OUTCOMES) await kv.set(`outcomes/${o.debateId}`, o, { onlyIfNew: true });
  seeded = true;
}

export async function getDebate(id: string): Promise<Debate | null> {
  await seed();
  return store().get<Debate>(`debates/${id}`);
}

/** Saves a new debate. Returns false if one already exists under that id (it is kept unchanged). */
export async function saveDebate(d: Debate): Promise<boolean> {
  await seed();
  return store().set(`debates/${d.id}`, d, { onlyIfNew: true });
}

export async function getOutcome(id: string) { await seed(); return store().get<Outcome>(`outcomes/${id}`); }
export async function saveOutcome(o: Outcome) { return store().set(`outcomes/${o.debateId}`, o, { onlyIfNew: true }); }

export async function votes(id: string): Promise<{ bull: number; bear: number }> {
  const kv = store();
  const [bull, bear] = await Promise.all([kv.list(`votes/${id}/bull/`), kv.list(`votes/${id}/bear/`)]);
  return { bull: bull.length, bear: bear.length };
}

export async function castVote(id: string, side: Side, voter: string) {
  const kv = store();
  const other = side === "bull" ? "bear" : "bull";
  await kv.del(`votes/${id}/${other}/${voter}`);
  await kv.set(`votes/${id}/${side}/${voter}`, { at: new Date().toISOString() });
}

export async function view(id: string): Promise<DebateView | null> {
  const debate = await getDebate(id);
  if (!debate) return null;
  const [outcome, v, check] = await Promise.all([getOutcome(id), votes(id), store().get<{ at: string }>(`checks/${id}`)]);
  return { debate, outcome, votes: v, status: outcome ? "settled" : "open", lastResultCheck: check?.at };
}

export async function companyLatest(key: string) { await seed(); return store().get<{ debateId: string; checkedAt: string }>(`company/${key}`); }
export async function setCompanyLatest(key: string, debateId: string) {
  const cur = await companyLatest(key);
  if (cur && cur.debateId > debateId) { await store().set(`company/${key}`, { ...cur, checkedAt: new Date().toISOString() }); return; }
  await store().set(`company/${key}`, { debateId, checkedAt: new Date().toISOString() });
}
export async function saveInsufficient(key: string, r: InsufficientReport) { await store().set(`insufficient/${key}`, r); }
export async function getInsufficient(key: string) { return store().get<InsufficientReport>(`insufficient/${key}`); }

export async function archive(): Promise<ArchiveEntry[]> {
  await seed();
  const kv = store();
  const ids = (await kv.list("debates/")).map((k) => k.slice("debates/".length));
  const rows = await Promise.all(ids.map(async (id) => {
    const [d, o] = await Promise.all([kv.get<Debate>(`debates/${id}`), kv.get<Outcome>(`outcomes/${id}`)]);
    if (!d) return null;
    const e: ArchiveEntry = {
      id, company: d.company.name, symbol: d.company.symbol, exchange: d.company.exchange,
      periodLabel: d.reportingPeriod.label, nextLabel: d.nextPeriod.label, question: d.question,
      metricLabel: d.metric.label, baseline: `${d.metric.baseline.toFixed(d.metric.decimals)}%`,
      createdAt: d.createdAt, status: o ? "settled" : "open", result: o?.result, featured: d.featured,
    };
    return e;
  }));
  return rows.filter((r): r is ArchiveEntry => !!r).sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.createdAt.localeCompare(a.createdAt));
}
