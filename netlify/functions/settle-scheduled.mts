// Runs daily on Netlify's servers (works while your laptop is off).
import type { Config } from "@netlify/functions";
import { archive, getDebate } from "../lib/repo";
import { checkResults, dueForCheck } from "../lib/settle";

export default async () => {
  const started = Date.now();
  const open = (await archive()).filter((e) => e.status === "open");
  for (const e of open) {
    if (Date.now() - started > 22000) break;
    const d = await getDebate(e.id);
    if (!d || !dueForCheck(d)) continue;
    try { await checkResults(d, { deadlineMs: 7000 }); } catch { /* next */ }
  }
};
export const config: Config = { schedule: "@daily" };
