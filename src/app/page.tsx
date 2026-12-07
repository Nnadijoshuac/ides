import type { Metadata } from "next";
import Link from "next/link";
import { Countdown } from "@/components/Countdown.tsx";
import { Hero } from "@/components/Hero.tsx";
import { daysLeft, within } from "@/lib/check.ts";
import { normalizeHost } from "@/lib/host.ts";
import index from "../../data/index.json";

type Row = (typeof index.rows)[number] & { verdict?: string; culprit?: string | null };

const rows = index.rows as Row[];
const groups = [...new Set(rows.map((r) => r.group))];
const { summary } = index;
const scanned = new Date(index.scannedAt).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const signers = Object.entries(
  rows.reduce<Record<string, string[]>>((acc, r) => {
    if (r.verdict === "blocked" && r.culprit) (acc[r.culprit] ??= []).push(r.host);
    return acc;
  }, {}),
).sort((a, b) => b[1].length - a[1].length);
const most = signers[0]?.[1].length ?? 1;
const googleCount = signers.filter(([w]) => /^WE\d$/.test(w)).reduce((n, [, h]) => n + h.length, 0);

const SIGNER_NAMES: Record<string, string> = {
  WE1: "WE1 · Google Trust Services",
  WE2: "WE2 · Google Trust Services",
};

const mark = { blocked: "■", exposed: "▪", ready: "·" } as Record<string, string>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ h?: string }> }): Promise<Metadata> {
  const { h } = await searchParams;
  const host = h ? normalizeHost(h) : null;
  const image = host ? `/api/og?h=${encodeURIComponent(host)}` : "/api/og";
  const title = host ? `Will Chrome block ${host} on March 15?` : "Will Chrome block your website on March 15?";
  return {
    title,
    openGraph: { title, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const { h } = await searchParams;
  const initial = h ? normalizeHost(h) ?? undefined : undefined;
  const days = daysLeft();

  return (
    <main className="wrap" id="top">
      <div className="status">
        <b>ides</b>
        <Countdown />
        <span>
          {summary.blocked} of the {summary.scanned} biggest sites would be blocked today
        </span>
        <span className="spacer" />
        <a href="https://github.com/Nnadijoshuac/ides">source</a>
      </div>

      <Hero key={initial ?? "none"} initial={initial} />

      <section className="block">
        <p className="label">Why now</p>
        <h2 className="big">
          AI found cracks in the math that keeps the internet private.
          <em>Chrome set a date.</em>
        </h2>
        <p className="sub">
          This month Anthropic and OpenAI said their AI models had found weaknesses in some of the cryptography that protects the web. Google responded with a deadline: from March 15, Chrome stops trusting certificates signed with P-256, one of the most common kinds. Every site that depends on one gets the red warning.
        </p>
      </section>

      <section className="block" id="list">
        <p className="label">The list</p>
        <h2 className="big">
          Would your favorite apps make it?
          <em>{summary.blocked} of {summary.scanned} wouldn&apos;t, if March 15 were today.</em>
        </h2>
        <p className="sub">
          We checked the sites people bank, shop and work on, on {scanned}. Red means Chrome would block it today. Most have time to fix it. Tap any name to check it again right now.
        </p>
        <div className="counts">
          <div className="r"><b>{summary.blocked}</b>would be blocked</div>
          <div className="a"><b>{summary.exposed}</b>open, with fixes to make</div>
          <div className="g"><b>{summary.ready}</b>safe</div>
          <div><b>{summary.pq}</b>use quantum-safe encryption</div>
        </div>
        <div className="legend">
          <span className="r">■ would be blocked</span>
          <span className="a">▪ open, with fixes to make</span>
          <span className="g">· safe</span>
        </div>
        <div className="wall">
          {groups.map((g) => (
            <div key={g}>
              <h3>{g}</h3>
              <ul>
                {rows
                  .filter((r) => r.group === g && r.ok)
                  .map((r) => (
                    <li key={r.host} className={r.verdict}>
                      <Link href={`/?h=${r.host}`} scroll title={r.culprit ? `Depends on ${r.culprit}` : undefined} style={{ textDecoration: "none" }}>
                        <span className="dot">{mark[r.verdict ?? ""]}</span> <span className="h">{r.host}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <p className="label">Who to blame</p>
        <h2 className="big">
          Most of these sites never chose P-256.
          <em>Their web host chose it for them.</em>
        </h2>
        <p className="sub">
          A few companies issue the certificates for millions of sites. Google&apos;s cover {googleCount} of the {summary.blocked} on our list. When Google swaps them, all of those sites are fixed at once.
        </p>
        <div className="signers">
          {signers.map(([who, hosts]) => (
            <div className="row" key={who}>
              <span>
                <span className="who">{SIGNER_NAMES[who] ?? who}</span>
                <br />
                <span className="bar">{"█".repeat(Math.max(1, Math.round((hosts.length / most) * 40)))}</span>
              </span>
              <span className="n">{hosts.length}</span>
              <span className="sites">{hosts.slice(0, 8).join("  ")}{hosts.length > 8 ? `  +${hosts.length - 8} more` : ""}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <p className="label">How it works</p>
        <h2 className="big">
          Three questions about your site.
          <em>Answered live, in about a second.</em>
        </h2>
        <ol className="how">
          <li>
            <h3>Who vouches for it?</h3>
            <p>Every site has a chain of certificates vouching that it&apos;s real. We read each one. If any of them is signed with P-256, Chrome will block the site.</p>
          </li>
          <li>
            <h3>What lock does it use?</h3>
            <p>Your own certificate can use P-256 too. Chrome won&apos;t block you for it, but Google wants it changed, so we tell you.</p>
          </li>
          <li>
            <h3>Is it ready for quantum computers?</h3>
            <p>We check if your server accepts the quantum-safe encryption Chrome already offers. If it does, what your visitors send today can&apos;t be read years from now.</p>
          </li>
        </ol>
      </section>

      <section className="block">
        <p className="label">What we can&apos;t see</p>
        <ul className="limits">
          <li>We check from one place. Big networks can serve different certificates in different countries.</li>
          <li>We read the certificates your server sends. Chrome can build a slightly different chain from its own list.</li>
          <li>Google hasn&apos;t said exactly what&apos;s wrong with P-256. We follow the rule Chrome announced, nothing more.</li>
          <li>The list is a snapshot. Tap a site to check it again live.</li>
        </ul>
        <p className="limits">
          Source:{" "}
          <a href="https://blog.google/security/keeping-https-connections-safe-in-chrome/">Keeping HTTPS connections safe in Chrome</a>, Chrome Security Team, December 3, 2026.
        </p>
      </section>

      <section className="close">
        <h2>
          {within(days)[0].toUpperCase() + within(days).slice(1)} left.
          <em>Check your site before your customers find out the hard way.</em>
        </h2>
        <a className="go" href="#top">Check my site</a>
      </section>

      <footer>
        <span>Built by <a href="https://x.com/NnadiJoshuaC">Joshua Nnadi</a></span>
        <span className="spacer" />
        <a href="https://github.com/Nnadijoshuac/ides">Source</a>
      </footer>
    </main>
  );
}
