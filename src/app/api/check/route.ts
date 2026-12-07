import { NextResponse, type NextRequest } from "next/server";
import { advise } from "@/lib/advice.ts";
import { checkCached, fromCache } from "@/lib/cached.ts";
import { daysLeft } from "@/lib/check.ts";
import { CheckError, normalizeHost } from "@/lib/host.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const hits = new Map<string, { n: number; reset: number }>();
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
  const host = normalizeHost(req.nextUrl.searchParams.get("host") ?? "");
  if (!host) return NextResponse.json({ error: "That doesn't look like a website address.", code: "invalid" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!fromCache(host) && limited(ip)) return NextResponse.json({ error: "Too many checks from you in a minute. Try again shortly.", code: "rate" }, { status: 429 });

  try {
    const result = await checkCached(host);
    return NextResponse.json({ result, steps: advise(result), daysLeft: daysLeft() });
  } catch (e) {
    if (e instanceof CheckError) return NextResponse.json({ error: e.message, code: e.code }, { status: 422 });
    return NextResponse.json({ error: "Something went wrong on our side.", code: "internal" }, { status: 500 });
  }
}
