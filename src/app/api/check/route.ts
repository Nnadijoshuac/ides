import { NextResponse, type NextRequest } from "next/server";
import { advise } from "@/lib/advice.ts";
import { check, daysLeft, type Result } from "@/lib/check.ts";
import { CheckError, normalizeHost } from "@/lib/host.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

// A recent answer is reused for ten minutes so a viral link doesn't hammer the site it names.
const cache = new Map<string, { at: number; result: Result }>();
const hits = new Map<string, { n: number; reset: number }>();
const TTL = 10 * 60_000;
const LIMIT = 20;

function limited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  h.n++;
  return h.n > LIMIT;
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("host") ?? "";
  const host = normalizeHost(raw);
  if (!host) return NextResponse.json({ error: "That doesn't look like a website address.", code: "invalid" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const cached = cache.get(host);
  if (cached && Date.now() - cached.at < TTL) {
    return NextResponse.json({ result: cached.result, steps: advise(cached.result), daysLeft: daysLeft(), cached: true });
  }
  if (limited(ip)) return NextResponse.json({ error: "Too many checks from you in a minute. Try again shortly.", code: "rate" }, { status: 429 });

  try {
    const result = await check(host);
    cache.set(host, { at: Date.now(), result });
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
    return NextResponse.json({ result, steps: advise(result), daysLeft: daysLeft(), cached: false });
  } catch (e) {
    if (e instanceof CheckError) return NextResponse.json({ error: e.message, code: e.code }, { status: 422 });
    return NextResponse.json({ error: "Something went wrong on our side.", code: "internal" }, { status: 500 });
  }
}
