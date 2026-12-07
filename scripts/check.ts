// Usage: pnpm check github.com [more hosts...]
import { check } from "../src/lib/check.ts";

for (const h of process.argv.slice(2)) {
  try {
    const r = await check(h);
    console.log(`\n${r.host}  ${r.verdict.toUpperCase()}  pq=${r.pq}  ${r.protocol}`);
    for (const c of r.chain) console.log(`  ${c.role.padEnd(12)} ${c.key.label.padEnd(12)} ${c.name}${c.p256 && c.role !== "leaf" ? "   <- distrusted" : ""}`);
  } catch (e) {
    console.log(`\n${h}  ERROR  ${(e as Error).message}`);
  }
}
