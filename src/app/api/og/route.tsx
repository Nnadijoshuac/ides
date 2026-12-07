import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { checkCached } from "@/lib/cached.ts";
import { DEADLINE, daysLeft, within, type Result } from "@/lib/check.ts";
import { normalizeHost } from "@/lib/host.ts";
import index from "../../../../data/index.json";

export const runtime = "nodejs";
export const maxDuration = 20;

const RED = "#ff4a3d";
const AMBER = "#f2b33d";
const GREEN = "#8fe3a8";
const MUTED = "#8b8a84";

const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/Inter-SemiBold.ttf")),
  readFile(join(process.cwd(), "assets/fonts/Inter-Medium.ttf")),
]);

// The picture that shows up when someone posts a result link.
export async function GET(req: NextRequest) {
  const host = normalizeHost(req.nextUrl.searchParams.get("h") ?? "");
  let r: Result | null = null;
  if (host) r = await checkCached(host).catch(() => null);
  const days = daysLeft();
  const [semi, medium] = await fonts;

  const line1 = r ? (r.verdict === "blocked" ? `Chrome will block ${r.host}` : r.verdict === "exposed" ? `${r.host} will stay open` : `${r.host} is safe`) : "Thousands of websites could go red in Chrome on March 15.";
  const line2 = r ? (r.verdict === "blocked" ? `in ${within(days)}.` : r.verdict === "exposed" ? "after March 15, with fixes to make." : "after March 15.") : "Is yours one of them?";
  const color = r ? (r.verdict === "blocked" ? RED : r.verdict === "exposed" ? AMBER : GREEN) : MUTED;
  const foot = r?.culprit ? `Because of one certificate: ${r.culprit.name}${r.culprit.org && !r.culprit.name.includes(r.culprit.org) ? `, from ${r.culprit.org}` : ""}` : `${index.summary.blocked} of the ${index.summary.scanned} biggest sites would be blocked today`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b0b0a", color: "#ecebe6", padding: "64px 72px", fontFamily: "Inter" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: MUTED, fontWeight: 500 }}>
          <span style={{ color: "#ecebe6" }}>ides</span>
          <span>
            <span style={{ color: RED, marginRight: 10 }}>{Math.max(0, Math.floor((DEADLINE - Date.now()) / 3_600_000)).toLocaleString("en-US")}</span> hours until Chrome starts blocking
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: r ? 76 : 70, fontWeight: 600, lineHeight: 1.08, letterSpacing: -2 }}>{line1}</div>
          <div style={{ fontSize: r ? 76 : 70, fontWeight: 600, lineHeight: 1.08, letterSpacing: -2, color }}>{line2}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: MUTED, fontWeight: 500 }}>
          <span>{foot}</span>
          <span style={{ color: "#ecebe6" }}>Check yours</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Inter", data: semi, weight: 600, style: "normal" },
        { name: "Inter", data: medium, weight: 500, style: "normal" },
      ],
      headers: { "cache-control": "public, max-age=600, s-maxage=600" },
    },
  );
}
