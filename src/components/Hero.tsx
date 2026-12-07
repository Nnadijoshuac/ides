"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/advice.ts";
import type { Result } from "@/lib/check.ts";
import { within } from "@/lib/deadline.ts";
import { Lock, type LockState } from "./Lock.tsx";

type Line = { text: string; tone?: "ok" | "warn" | "bad" | "v" };
type Answer = { result: Result; steps: Step[]; daysLeft: number };

const TRIES = ["github.com", "chatgpt.com", "coinbase.com", "vercel.com", "your-bank.com"];

function dots(left: string, right: string, width = 46) {
  return `${left} ${".".repeat(Math.max(3, width - left.length - right.length))} ${right}`;
}

function linesFor(r: Result): Line[] {
  const out: Line[] = [
    { text: dots(`find ${r.host}`, r.ip) },
    { text: dots("connect", r.protocol ?? "unknown") },
  ];
  for (const c of r.chain) {
    const tag = c.role === "leaf" ? "site" : c.role === "root" ? "root" : "ca";
    const name = c.name.length > 26 ? c.name.slice(0, 25) + "…" : c.name;
    const bad = c.p256 && c.role !== "leaf";
    out.push({ text: dots(`${tag.padEnd(4)} ${name}`, c.key.label) + (bad ? "  blocked" : c.p256 ? "  change" : "  ok"), tone: bad ? "bad" : c.p256 ? "warn" : "ok" });
  }
  out.push({ text: dots("quantum-safe encryption", r.pq ? "yes" : "no") + (r.pq ? "  ok" : "  missing"), tone: r.pq ? "ok" : "warn" });
  return out;
}

function headline(r: Result, days: number) {
  if (r.verdict === "blocked") return <>Chrome will block {r.host} <em>in {within(days)}.</em></>;
  if (r.verdict === "exposed") return <>{r.host} <em>will stay open.</em></>;
  return <>{r.host} <em>is safe.</em></>;
}

function summary(r: Result) {
  if (r.verdict === "blocked")
    return `From March 15, visitors will see a full-page warning instead of the site. The cause is one certificate, ${r.culprit!.name}, that Chrome stops trusting that day. Replace it before then and nobody will ever notice.`;
  if (r.verdict === "exposed")
    return "Chrome will keep opening it after March 15. Google still asks for one or two changes, listed below.";
  return "Chrome will keep opening it after March 15, and it already uses quantum-safe encryption. Nothing to do.";
}

export function Hero({ initial }: { initial?: string }) {
  const [host, setHost] = useState(initial ?? "");
  const [state, setState] = useState<LockState>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [copied, setCopied] = useState(false);
  const run = useRef(0);

  const go = useCallback(async (target: string) => {
    const id = ++run.current;
    const clean = target.trim();
    if (!clean) return;
    setAnswer(null);
    setCopied(false);
    setState("checking");
    setLines([{ text: `> ides check ${clean}`, tone: "v" }]);
    const url = new URL(window.location.href);
    url.searchParams.set("h", clean);
    window.history.replaceState(null, "", url);
    const started = performance.now();
    let data: Answer | { error: string };
    try {
      const res = await fetch(`/api/check?host=${encodeURIComponent(clean)}`);
      data = await res.json();
    } catch {
      data = { error: "Couldn't reach the checker. Are you online?" };
    }
    if (id !== run.current) return;
    // Hold the spin for a beat so a cached answer doesn't flash past.
    await new Promise((r) => setTimeout(r, Math.max(0, 700 - (performance.now() - started))));
    if ("error" in data) {
      setLines((l) => [...l, { text: data.error, tone: "bad" }]);
      setState("idle");
      return;
    }
    const all = linesFor(data.result);
    for (const line of all) {
      await new Promise((r) => setTimeout(r, 150));
      if (id !== run.current) return;
      setLines((l) => [...l, line]);
    }
    await new Promise((r) => setTimeout(r, 250));
    if (id !== run.current) return;
    setState(data.result.verdict);
    setAnswer(data);
  }, []);

  useEffect(() => {
    if (initial) go(initial);
  }, [initial, go]);

  const share = answer
    ? (() => {
        const r = answer.result;
        const link = `${window.location.origin}/?h=${r.host}`;
        const text =
          r.verdict === "blocked"
            ? `In ${within(answer.daysLeft)}, Chrome will show a red warning instead of ${r.host}. Will yours be next?`
            : r.verdict === "exposed"
              ? `${r.host} will still open in Chrome after March 15. Will yours?`
              : `${r.host} is safe from Chrome's March 15 cutoff. Is yours?`;
        return { link, x: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}` };
      })()
    : null;

  return (
    <div className="hero">
      <div>
        <h1>
          Thousands of websites could go red in Chrome on March 15.
          <em>Is yours one of them?</em>
        </h1>
        <p className="lede">
          Your customers won&apos;t see your site. They&apos;ll see a warning telling them it isn&apos;t safe. <strong>Gmail, ChatGPT, GitHub and Coinbase</strong> would all get it if March 15 were today. Find out in five seconds if yours will, and how to fix it before anyone notices.
        </p>
        <form
          className="prompt"
          onSubmit={(e) => {
            e.preventDefault();
            go(host);
          }}
        >
          <span>&gt;</span>
          <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="yourwebsite.com" spellCheck={false} autoCapitalize="none" autoComplete="off" aria-label="Your website" />
          <button type="submit">Check my site ↵</button>
        </form>
        {!lines.length && (
          <div className="tries">
            or try{" "}
            {TRIES.slice(0, 4).map((t) => (
              <button key={t} type="button" onClick={() => { setHost(t); go(t); }}>
                {t}
              </button>
            ))}
          </div>
        )}
        {!!lines.length && (
          <pre className="log" aria-live="polite">
            {lines.map((l, i) => (
              <div key={i} className={l.tone}>
                {l.text}
              </div>
            ))}
          </pre>
        )}
        {answer && (
          <div className={`verdict ${answer.result.verdict}`}>
            <h2>{headline(answer.result, answer.daysLeft)}</h2>
            <p>{summary(answer.result)}</p>
            <div className="actions">
              <a href={share!.x} target="_blank" rel="noreferrer">Post it on X</a>
              <button type="button" onClick={() => { navigator.clipboard.writeText(share!.link); setCopied(true); }}>
                {copied ? "Link copied" : "Copy the link"}
              </button>
            </div>
            <ol className="steps">
              {answer.steps.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                  {s.code && <pre>{s.code}</pre>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      <div className="art">
        <Lock state={state} />
      </div>
    </div>
  );
}
