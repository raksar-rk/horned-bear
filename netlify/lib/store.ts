// Key/value storage. On Netlify this is Netlify Blobs (site-wide store, kept
// across deploys). Tests and local scripts use a folder on disk instead.
import { getStore } from "@netlify/blobs";
import { promises as fs } from "node:fs";
import path from "node:path";

export interface KV {
  get<T>(key: string): Promise<T | null>;
  /** Returns false when onlyIfNew is set and the key already exists. */
  set(key: string, value: unknown, opts?: { onlyIfNew?: boolean }): Promise<boolean>;
  list(prefix: string): Promise<string[]>;
  del(key: string): Promise<void>;
}

class BlobKV implements KV {
  private s = getStore({ name: "bull-vs-bear", consistency: "strong" });
  async get<T>(key: string) { return ((await this.s.get(key, { type: "json" })) as T) ?? null; }
  async set(key: string, value: unknown, opts?: { onlyIfNew?: boolean }) {
    if (opts?.onlyIfNew) {
      const r = await this.s.setJSON(key, value, { onlyIfNew: true });
      return r.modified;
    }
    await this.s.setJSON(key, value);
    return true;
  }
  async list(prefix: string) {
    const out: string[] = [];
    for await (const page of this.s.list({ prefix, paginate: true })) out.push(...page.blobs.map((b) => b.key));
    return out;
  }
  async del(key: string) { await this.s.delete(key); }
}

class DiskKV implements KV {
  constructor(private dir: string) {}
  private file(key: string) { return path.join(this.dir, encodeURIComponent(key) + ".json"); }
  async get<T>(key: string) {
    try { return JSON.parse(await fs.readFile(this.file(key), "utf8")) as T; } catch { return null; }
  }
  async set(key: string, value: unknown, opts?: { onlyIfNew?: boolean }) {
    await fs.mkdir(this.dir, { recursive: true });
    if (opts?.onlyIfNew && (await this.get(key)) !== null) return false;
    await fs.writeFile(this.file(key), JSON.stringify(value));
    return true;
  }
  async list(prefix: string) {
    try {
      return (await fs.readdir(this.dir))
        .map((f) => decodeURIComponent(f.replace(/\.json$/, "")))
        .filter((k) => k.startsWith(prefix));
    } catch { return []; }
  }
  async del(key: string) { await fs.rm(this.file(key), { force: true }); }
}

let kv: KV | null = null;
export function store(): KV {
  if (!kv) kv = process.env.BB_STORE_DIR ? new DiskKV(process.env.BB_STORE_DIR) : new BlobKV();
  return kv;
}
export function resetStoreForTests() { kv = null; }
