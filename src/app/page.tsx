import Link from "next/link";
import { Hero } from "@/components/Hero.tsx";
import { daysLeft } from "@/lib/check.ts";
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

const SIGNER_NAMES: Record<string, string> = {
  WE1: "WE1 · Google Trust Services",
  WE2: "WE2 · Google Trust Services",
};

const mark = { blocked: "■", exposed: "▪", ready: "·" } as Record<string, string>;

export default async function Page({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const { h } = await searchParams;
  const initial = h ? normalizeHost(h) ?? undefined : undefined;
  const days = daysLeft();

  return (
    <main className="wrap" id="top">
      <div className="status">
        <b>ides</b>
        <span>
          <span className="r">{days}</span> days to 15 Mar 2027
        </span>
        <span>
          {summary.blocked} of {summary.scanned} popular sites chain to a P-256 CA
        </span>
        <span className="spacer" />
        <a href="https://github.com/Nnadijoshuac/ides">source</a>
      </div>

      <Hero key={initial ?? "none"} initial={initial} />

      <section className="block" id="list">
        <p className="label">The list</p>
        <h2 className="big">
          {summary.blocked} sites you use every day are on it.
          <em>Checked on {scanned}. Most will fix it in time.</em>
        </h2>
        <p className="sub">
          We ran the same check on {summary.scanned} of the sites people log in to, pay with and build on. Red ones chain to a P-256 certificate authority right now, so Chrome would block them if nothing changes before 15 March. Click any of them to check it live.
        </p>
        <div className="counts">
          <div className="r"><b>{summary.blocked}</b>would be blocked</div>
          <div className="a"><b>{summary.exposed}</b>open, with homework</div>
          <div className="g"><b>{summary.ready}</b>ready</div>
          <div><b>{summary.pq}</b>speak post-quantum</div>
        </div>
        <div className="legend">
          <span className="r">■ blocked</span>
          <span className="a">▪ P-256 key or no post-quantum</span>
          <span className="g">· ready</span>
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
                      <Link href={`/?h=${r.host}`} scroll title={r.culprit ? `Chains to ${r.culprit}` : undefined} style={{ textDecoration: "none" }}>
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
        <p className="label">Who signs them</p>
        <h2 className="big">
          A handful of intermediates.
          <em>Thousands of sites behind each one.</em>
        </h2>
        <p className="sub">
          Most sites never chose P-256. Their host or CDN picked the certificate for them, so one swap at Google Trust Services or Sectigo moves thousands of sites at once.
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
        <p className="label">How the check works</p>
        <h2 className="big">
          Three questions per site.
          <em>Asked live, from our server to yours.</em>
        </h2>
        <ol className="how">
          <li>
            <h3>Which CAs sign it?</h3>
            <p>We open a real TLS connection and read every certificate the server sends, then look at each CA&apos;s key. Any P-256 key above your own certificate means a red screen in Chrome from 15 March.</p>
          </li>
          <li>
            <h3>What is your own key?</h3>
            <p>Chrome won&apos;t block a P-256 key on your own certificate, but Google and Let&apos;s Encrypt both ask sites to move to P-384 or RSA.</p>
          </li>
          <li>
            <h3>Does it speak post-quantum?</h3>
            <p>We open a second connection that offers only X25519MLKEM768. If the server accepts, traffic recorded today can&apos;t be read later.</p>
          </li>
        </ol>
      </section>

      <section className="block">
        <p className="label">What it can&apos;t see</p>
        <ul className="limits">
          <li>We check from one place. Big CDNs can hand different certificates to different regions or browsers.</li>
          <li>Chrome builds its own path to a root. We report the chain your server sends, which is the part you control.</li>
          <li>Google hasn&apos;t published the details of the P-256 weakness. Ides follows Chrome&apos;s announced rule and nothing more.</li>
          <li>The list above is a snapshot. Click a site to check it again live.</li>
        </ul>
        <p className="limits">
          Source:{" "}
          <a href="https://blog.google/security/keeping-https-connections-safe-in-chrome/">Keeping HTTPS connections safe in Chrome</a>, Chrome Security Team, 3 December 2026.
        </p>
      </section>

      <section className="close">
        <h2>
          {days} days is one renewal cycle.
          <em>Check the sites you run before your visitors do.</em>
        </h2>
        <a className="go" href="#top">&gt; ides check yoursite.com</a>
      </section>

      <footer>
        <span>Built by <a href="https://x.com/NnadiJoshuaC">Joshua Nnadi</a></span>
        <span className="spacer" />
        <a href="https://github.com/Nnadijoshuac/ides">Source</a>
      </footer>
    </main>
  );
}
