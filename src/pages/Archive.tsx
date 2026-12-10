import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ArchiveEntry } from "../../shared/types";
import { api, fmtDate } from "../api";

export function StatusPill({ e }: { e: Pick<ArchiveEntry, "status" | "result"> }) {
  if (e.status === "open") return <span className="pill open">Awaiting results</span>;
  if (e.result === "draw") return <span className="pill draw">Draw</span>;
  return <span className={`pill ${e.result}`}>{e.result === "bull" ? "Bull was right" : "Bear was right"}</span>;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-09-30" → "Sep '26" (apostrophe years, after Bleibtgleich's awards list). */
export const shortQ = (iso: string) => `${MON[Number(iso.slice(5, 7)) - 1]} '${iso.slice(2, 4)}`;
const periodEnd = (id: string) => id.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? "";

/** Archive grouped by the quarter each debate starts from. */
export function GroupedArchive({ items }: { items: ArchiveEntry[] }) {
  if (!items.length) return <ArchiveList items={items} />;
  const groups = new Map<string, ArchiveEntry[]>();
  for (const e of [...items].sort((a, b) => periodEnd(b.id).localeCompare(periodEnd(a.id)))) {
    const k = periodEnd(e.id);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return (
    <>
      {[...groups.entries()].map(([k, list]) => (
        <section key={k} className="period-group" aria-labelledby={`g-${k}`}>
          <h2 id={`g-${k}`} className="period-head">Quarter to {shortQ(k)} <span>({list.length})</span></h2>
          <ArchiveList items={list} />
        </section>
      ))}
    </>
  );
}

export function ArchiveList({ items }: { items: ArchiveEntry[] }) {
  if (!items.length) return <p className="intro">No debates yet. Search for a company above to create the first one.</p>;
  return (
    <ul className="index">
      {items.map((e) => (
        <li key={e.id}>
          <Link to={`/d/${e.id}`}>
            <span className="code">{e.exchange}: {e.symbol}<small>{e.periodLabel} to {e.nextLabel}</small></span>
            <span className="qq">{e.question}<small>{e.company}. Written {fmtDate(e.createdAt)}.</small></span>
            <StatusPill e={e} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Archive() {
  const [items, setItems] = useState<ArchiveEntry[] | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "settled">("all");
  const [error, setError] = useState("");
  useEffect(() => { api.archive().then(setItems).catch((e) => setError((e as Error).message)); }, []);
  const shown = useMemo(() => (items ?? []).filter((e) => filter === "all" || e.status === filter), [items, filter]);
  return (
    <main id="main" className="wrap" style={{ paddingTop: "2.5rem" }}>
      <h1 className="h2" style={{ fontSize: "var(--s4)" }}>Archive {items && items.length > 0 && <span className="range">{shortQ([...items].map((e) => periodEnd(e.id)).sort()[0])} – {shortQ([...items].map((e) => periodEnd(e.id)).sort().at(-1)!)}</span>}</h1>
      <p className="intro">Every debate the site has written. Debates are saved per company, exchange and reporting period, so a repeat search opens the same one.</p>
      <div className="vote-row" role="group" aria-label="Filter">
        {(["all", "open", "settled"] as const).map((f) => (
          <button key={f} className={`btn ${filter === f ? "" : "ghost"}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "all" ? `All (${items?.length ?? 0})` : f === "open" ? "Awaiting results" : "Settled"}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {items ? <GroupedArchive items={shown} /> : !error && <p className="skeleton">Loading…</p>}
    </main>
  );
}
