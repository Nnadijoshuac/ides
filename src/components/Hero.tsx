"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/advice.ts";
import type { Result } from "@/lib/check.ts";
import { Lock, type LockState } from "./Lock.tsx";

type Line = { text: string; tone?: "ok" | "warn" | "bad" | "v" };
type Answer = { result: Result; steps: Step[]; daysLeft: number };

const TRIES = ["github.com", "chatgpt.com", "coinbase.com", "vercel.com", "your-bank.com"];

function dots(left: string, right: string, width = 46) {
  return `${left} ${".".repeat(Math.max(3, width - left.length - right.length))} ${right}`;
}

function linesFor(r: Result): Line[] {
  const out: Line[] = [
    { text: dots(`resolve ${r.host}`, r.ip) },
    { text: dots("handshake", r.protocol ?? "unknown") },
  ];
  for (const c of r.chain) {
    const tag = c.role === "leaf" ? "site" : c.role === "root" ? "root" : "ca";
    const name = c.name.length > 26 ? c.name.slice(0, 25) + "…" : c.name;
    const bad = c.p256 && c.role !== "leaf";
    out.push({ text: dots(`${tag.padEnd(4)} ${name}`, c.key.label) + (bad ? "  distrusted" : c.p256 ? "  move off" : "  ok"), tone: bad ? "bad" : c.p256 ? "warn" : "ok" });
  }
  out.push({ text: dots("post-quantum key exchange", r.pq ? "yes" : "no") + (r.pq ? "  ok" : "  missing"), tone: r.pq ? "ok" : "warn" });
  return out;
}

function headline(r: Result, days: number) {
  if (r.verdict === "blocked") return <>{r.host} <em>goes red in {days} days.</em></>;
  if (r.verdict === "exposed") return <>{r.host} <em>stays up, with homework.</em></>;
  return <>{r.host} <em>is ready.</em></>;
}

function summary(r: Result) {
  if (r.verdict === "blocked")
    return `Its certificate chain runs through ${r.culprit!.name}, a certificate authority that signs with P-256. From 15 March 2027 Chrome shows visitors a full-page warning instead of this site, unless the certificate is replaced first.`;
  if (r.verdict === "exposed")
    return "Chrome will keep opening it. The chain is clear of P-256 CAs, but there's still work Google asks site owners to do.";
  return "No P-256 certificate authority in the chain, and the server already uses hybrid post-quantum key exchange.";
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
            ? `${r.host} will show a full-page warning in Chrome in ${answer.daysLeft} days. Its certificate chain runs through ${r.culprit!.name}, a P-256 CA. Check yours:`
            : r.verdict === "exposed"
              ? `${r.host} survives Chrome's P-256 cutoff on 15 March, but still has work to do. Check yours:`
              : `${r.host} is ready for Chrome's P-256 cutoff on 15 March. Check yours:`;
        return { link, x: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}` };
      })()
    : null;

  return (
    <div className="hero">
      <div>
        <h1>
          On 15 March, Chrome stops trusting P-256.
          <em>Will your site still open?</em>
        </h1>
        <p className="lede">
          Sites whose certificates come from a P-256 certificate authority get a full-page warning instead of the page. <strong>Gmail, ChatGPT, GitHub and Coinbase</strong> are on that path today. Miss the date and your visitors meet a red screen. Swap one certificate and they never notice.
        </p>
        <form
          className="prompt"
          onSubmit={(e) => {
            e.preventDefault();
            go(host);
          }}
        >
          <span>&gt; ides check</span>
          <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="yoursite.com" spellCheck={false} autoCapitalize="none" autoComplete="off" aria-label="Website to check" />
          <button type="submit">enter ↵</button>
        </form>
        {!lines.length && (
          <div className="tries">
            try{" "}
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
                {copied ? "Link copied" : "Copy link"}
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
