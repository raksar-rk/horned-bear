// Optional AI writer. It may only rephrase and choose among disclosures the rule
// engine already found. Output is rejected (and the rule-based text kept) if it
// cites anything outside that pool or introduces a number not in the sources.
import type { Debate, Evidence, Thesis } from "../../shared/types";
import { env, aiEnabled } from "./env";
import { httpFetch } from "./http";
import type { AnalyzeOk } from "./analyze";

interface AiThesis { prediction: string; evidence: { id: string; headline: string; text: string }[]; rebuttal: { against_id: string; text: string; support_id: string } }
interface AiOut { bull: AiThesis; bear: AiThesis }

function prompt(d: Debate, pool: AnalyzeOk["pool"]): string {
  return [
    `You write a balanced, plain-English stock debate. Company: ${d.company.name}. Question: ${d.question}`,
    `Agreed facts:\n${d.facts.map((f, i) => `F${i + 1}. ${f.text}`).join("\n")}`,
    `Disclosures you may use (id, side, quote):\n${pool.map((p) => `${p.id} [${p.side}] "${p.quote}"`).join("\n")}`,
    `Rules: Use ONLY the disclosures and facts above. Do not add any number that is not in them. Each side gives a one-sentence prediction, exactly two evidence items (each tied to one disclosure id of its own side, with a short headline and 1-2 sentence explanation), and a rebuttal aimed at the other side's strongest disclosure (against_id) supported by one of its own ids (support_id). No hype, no investment advice.`,
    `Reply with JSON only: {"bull":{"prediction":"","evidence":[{"id":"","headline":"","text":""},{"id":"","headline":"","text":""}],"rebuttal":{"against_id":"","text":"","support_id":""}},"bear":{...same}}`,
  ].join("\n\n");
}

async function call(p: string): Promise<string> {
  const provider = env.aiProvider;
  if (provider === "anthropic") {
    const r = await httpFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.aiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: env.aiModel || "claude-haiku-5-5", max_tokens: 1400, messages: [{ role: "user", content: p }] }),
      timeoutMs: 8500,
    });
    if (!r.ok) throw new Error(`AI HTTP ${r.status}`);
    const j = (await r.json()) as { content: { type: string; text?: string }[] };
    return j.content.map((c) => c.text ?? "").join("");
  }
  // Any OpenAI-compatible endpoint (OpenAI, Google Gemini's OpenAI endpoint, Groq, OpenRouter …)
  const base = (env.aiBaseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const r = await httpFetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.aiKey}` },
    body: JSON.stringify({ model: env.aiModel || "gpt-4o-mini", messages: [{ role: "user", content: p }], temperature: 0.2, response_format: { type: "json_object" } }),
    timeoutMs: 8500,
  });
  if (!r.ok) throw new Error(`AI HTTP ${r.status}`);
  const j = (await r.json()) as { choices: { message: { content: string } }[] };
  return j.choices[0]?.message?.content ?? "";
}

const nums = (s: string) => (s.match(/\d+(?:\.\d+)?/g) || []).map((x) => x.replace(/\.0+$/, ""));

export function validate(out: AiOut, d: Debate, pool: AnalyzeOk["pool"]): string | null {
  const allowed = new Set([...pool.map((p) => p.quote), ...d.facts.map((f) => f.text), d.question].flatMap(nums));
  for (const side of ["bull", "bear"] as const) {
    const t = out[side];
    if (!t || !t.prediction || t.evidence?.length !== 2 || !t.rebuttal) return `${side}: wrong shape`;
    for (const e of t.evidence) {
      const p = pool.find((x) => x.id === e.id);
      if (!p || p.side !== side) return `${side}: evidence id ${e.id} not in its pool`;
    }
    if (t.evidence[0].id === t.evidence[1].id) return `${side}: duplicate evidence`;
    const other = side === "bull" ? "bear" : "bull";
    if (!pool.find((x) => x.id === t.rebuttal.against_id && x.side === other)) return `${side}: rebuttal target invalid`;
    if (!pool.find((x) => x.id === t.rebuttal.support_id && x.side === side)) return `${side}: rebuttal support invalid`;
    const text = [t.prediction, ...t.evidence.flatMap((e) => [e.headline, e.text]), t.rebuttal.text].join(" ");
    const bad = nums(text).filter((n) => !allowed.has(n));
    if (bad.length) return `${side}: unsupported numbers ${bad.join(", ")}`;
  }
  return null;
}

export async function aiRewrite(a: AnalyzeOk): Promise<{ debate: Debate; note: string }> {
  if (!aiEnabled()) return { debate: a.debate, note: "" };
  const d = a.debate;
  try {
    const raw = await call(prompt(d, a.pool));
    const out = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as AiOut;
    const err = validate(out, d, a.pool);
    if (err) return { debate: d, note: `AI draft rejected (${err}); rule-based text kept.` };
    const build = (side: "bull" | "bear", base: Thesis): Thesis => {
      const t = out[side];
      const ev: Evidence[] = t.evidence.map((e) => ({ headline: e.headline, text: e.text, citations: [a.pool.find((p) => p.id === e.id)!.citation] }));
      const against = a.pool.find((p) => p.id === t.rebuttal.against_id)!;
      return { ...base, prediction: t.prediction, evidence: ev, rebuttal: { against: against.headline.toLowerCase(), text: t.rebuttal.text, citations: [a.pool.find((p) => p.id === t.rebuttal.support_id)!.citation] } };
    };
    return {
      debate: {
        ...d,
        bull: build("bull", d.bull),
        bear: build("bear", d.bear),
        generation: { mode: "ai", model: env.aiModel || (env.aiProvider === "anthropic" ? "claude-haiku-5-5" : "gpt-4o-mini"), notes: [
          "Wording by AI, limited to the disclosures the rule engine found. Each claim was checked: every cited passage comes from the listed documents, and no number appears that is not in them.",
          d.generation.notes[1],
        ] },
      },
      note: "",
    };
  } catch (e) {
    return { debate: d, note: `AI step skipped (${(e as Error).message}); rule-based text kept.` };
  }
}
