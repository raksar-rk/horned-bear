// Look for the next period's official figure and record the outcome once.
// The original debate is never rewritten; the outcome lives under its own key.
import type { Debate, Outcome } from "../../shared/types";
import { judge } from "../../shared/types";
import { extractOutcome, human } from "./analyze";
import { discover } from "./discover";
import { readCandidate } from "./read";
import { getOutcome, saveOutcome } from "./repo";
import { store } from "./store";

const GRACE_DAYS = 10; // companies rarely publish within 10 days of quarter end

export function dueForCheck(d: Debate, today = new Date()): boolean {
  return Date.parse(d.nextPeriod.endDate) + GRACE_DAYS * 864e5 <= today.getTime();
}

export async function checkResults(d: Debate, opts: { force?: boolean; deadlineMs?: number } = {}): Promise<{ outcome: Outcome | null; note: string }> {
  const existing = await getOutcome(d.id);
  if (existing) return { outcome: existing, note: "Already settled." };
  if (!dueForCheck(d)) return { outcome: null, note: `Awaiting results: ${d.nextPeriod.label} ends ${human(d.nextPeriod.endDate)}.` };
  const kv = store();
  const last = await kv.get<{ at: string }>(`checks/${d.id}`);
  if (!opts.force && last && Date.now() - Date.parse(last.at) < 12 * 3600e3) return { outcome: null, note: `Checked recently (${last.at.slice(0, 16).replace("T", " ")} UTC).` };
  await kv.set(`checks/${d.id}`, { at: new Date().toISOString() });

  const deadline = Date.now() + (opts.deadlineMs ?? 8000);
  const today = new Date().toISOString().slice(0, 10);
  const { candidates } = await discover(d.company, { periodHint: d.nextPeriod.label.startsWith("Q") ? d.nextPeriod.label : `quarter ended ${human(d.nextPeriod.endDate)}`, max: 3 });
  const fresh = candidates.filter((c) => !d.sources.some((s) => s.url === c.url));
  for (const c of fresh) {
    if (Date.now() > deadline - 2500) break;
    try {
      const doc = await readCandidate(c, Math.max(2000, deadline - Date.now() - 1500));
      const found = extractOutcome([doc], d.company, d.metric.key, d.nextPeriod.endDate, today);
      if (!found) continue;
      const o: Outcome = {
        debateId: d.id,
        value: found.value,
        display: `${found.value.toFixed(Math.max(d.metric.decimals, found.decimals))}%`,
        period: d.nextPeriod,
        source: found.source,
        citation: found.citation,
        recordedAt: new Date().toISOString(),
        result: judge(d.metric.baseline, found.value, d.metric.decimals),
        method: "automatic",
      };
      await saveOutcome(o);
      return { outcome: (await getOutcome(d.id)) ?? o, note: "Result found." };
    } catch { /* try next document */ }
  }
  return { outcome: null, note: `No official ${d.nextPeriod.label} figure found yet.` };
}
