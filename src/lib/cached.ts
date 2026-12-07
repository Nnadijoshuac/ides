import { check, type Result } from "./check.ts";

// A recent answer is reused for ten minutes so a viral link doesn't hammer the site it names.
const TTL = 10 * 60_000;
const cache = new Map<string, { at: number; result: Result }>();

export function fromCache(host: string): Result | null {
  const hit = cache.get(host);
  return hit && Date.now() - hit.at < TTL ? hit.result : null;
}

export async function checkCached(host: string): Promise<Result> {
  const hit = fromCache(host);
  if (hit) return hit;
  const result = await check(host);
  cache.set(host, { at: Date.now(), result });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return result;
}
