// Checks every site in the index and writes data/index.json. Usage: pnpm scan
import { writeFileSync } from "node:fs";
import { check, type Result } from "../src/lib/check.ts";
import { ALL_SITES } from "../src/lib/sites.ts";

type Row = { host: string; group: string } & (
  | { ok: true; verdict: Result["verdict"]; pq: boolean; leaf: string; culprit: string | null; culpritKey: string | null; chain: string[] }
  | { ok: false; error: string }
);

const rows: Row[] = [];
let next = 0;

async function worker() {
  while (next < ALL_SITES.length) {
    const site = ALL_SITES[next++];
    let row: Row;
    try {
      const r = await check(site.host, 10_000);
      row = { ...site, ok: true, verdict: r.verdict, pq: r.pq, leaf: r.chain[0]?.key.label ?? "", culprit: r.culprit?.name ?? null, culpritKey: r.culprit?.key.label ?? null, chain: r.chain.map((c) => `${c.name} (${c.key.label})`) };
    } catch (e) {
      row = { ...site, ok: false, error: (e as Error).message };
    }
    rows.push(row);
    process.stdout.write(`${row.ok ? row.verdict.padEnd(8) : "error   "} ${site.host}\n`);
  }
}

await Promise.all(Array.from({ length: 12 }, worker));
const order = new Map(ALL_SITES.map((s, i) => [s.host, i]));
rows.sort((a, b) => order.get(a.host)! - order.get(b.host)!);
const ok = rows.filter((r) => r.ok);
const count = (v: string) => ok.filter((r) => r.ok && r.verdict === v).length;
const summary = { scanned: ok.length, blocked: count("blocked"), exposed: count("exposed"), ready: count("ready"), pq: ok.filter((r) => r.ok && r.pq).length };
writeFileSync("data/index.json", JSON.stringify({ scannedAt: new Date().toISOString(), summary, rows }, null, 1) + "\n");
console.log(summary);
