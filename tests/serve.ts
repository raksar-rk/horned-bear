// Local stand-in for Netlify: serves dist/ with the same redirect rules as
// netlify.toml and routes /api/* to the real function handlers.
// MOCK=1 uses recorded provider responses (tests/mock-net.ts) and a temp store.
// Run: npm run build && MOCK=1 npx tsx tests/serve.ts
import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.env.MOCK) {
  process.env.BB_STORE_DIR ||= mkdtempSync(path.join(os.tmpdir(), "bb-serve-"));
  process.env.ALPHA_VANTAGE_API_KEY ||= "mock"; process.env.TAVILY_API_KEY ||= "mock"; process.env.SEC_USER_AGENT ||= "mock mock@example.com";
  const { setFetchOverride } = await import("../netlify/lib/http");
  const { mockFetch } = await import("./mock-net");
  setFetchOverride(mockFetch);
}

type Fn = { handler: (req: Request, ctx: unknown) => Promise<Response> | Response; path?: string };
const fns: Fn[] = [];
for (const f of await readdir(path.join(root, "netlify/functions"))) {
  const m = await import(pathToFileURL(path.join(root, "netlify/functions", f)).href);
  if (m.config?.path) fns.push({ handler: m.default, path: m.config.path });
}
function match(pattern: string, p: string): Record<string, string> | null {
  const a = pattern.split("/"), b = p.split("/");
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}
const SPA = [/^\/d\/.+/, /^\/archive$/, /^\/method$/, /^\/status$/];
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

http.createServer(async (req, res) => {
  const url = new URL(req.url!, "http://localhost");
  for (const f of fns) {
    const params = match(f.path!, url.pathname);
    if (!params) continue;
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const r = await f.handler(new Request(url, { method: req.method, headers: req.headers as HeadersInit, body: chunks.length ? Buffer.concat(chunks) : undefined }), { params, ip: "127.0.0.1" });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let file = url.pathname === "/" ? "/index.html" : url.pathname;
  if (SPA.some((re) => re.test(url.pathname))) file = "/index.html";
  try {
    const body = await readFile(path.join(root, "dist", file));
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404, { "content-type": "text/plain" }); res.end("Not found"); }
}).listen(Number(process.env.PORT || 8888), () => console.log(`serving on http://localhost:${process.env.PORT || 8888}`));
