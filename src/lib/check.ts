import tls from "node:tls";
import { CheckError, normalizeHost, resolvePublic } from "./host.ts";

// Chrome stops trusting ECDSA P-256 CA keys at 00:00 UTC on this date (Chrome Security, 3 Dec 2026).
export const DEADLINE = Date.UTC(2027, 2, 15);
export const PQ_GROUP = "X25519MLKEM768";

export type Key = { kind: "ec" | "rsa" | "other"; curve?: string; bits?: number; label: string };
export type Cert = {
  role: "leaf" | "intermediate" | "root";
  name: string;
  org?: string;
  key: Key;
  p256: boolean;
  expires: string;
};
export type Verdict = "blocked" | "exposed" | "ready";
export type Result = {
  host: string;
  ip: string;
  checkedAt: string;
  protocol: string | null;
  trusted: boolean;
  chain: Cert[];
  pq: boolean;
  verdict: Verdict;
  // The first CA in the chain with a P-256 key. This is the one Chrome will refuse.
  culprit: Cert | null;
  leafP256: boolean;
};

type Peer = tls.DetailedPeerCertificate & { nistCurve?: string; asn1Curve?: string; pubkey?: Buffer };

function keyOf(c: Peer): Key {
  if (c.modulus) return { kind: "rsa", bits: c.bits, label: `RSA ${c.bits}` };
  const curve = c.nistCurve ?? c.asn1Curve;
  if (curve) {
    const nice = curve === "prime256v1" ? "P-256" : curve === "secp384r1" ? "P-384" : curve === "secp521r1" ? "P-521" : curve;
    return { kind: "ec", curve: nice, bits: c.bits, label: `ECDSA ${nice}` };
  }
  return { kind: "other", bits: c.bits, label: c.bits ? `${c.bits}-bit key` : "Unknown key" };
}

function nameOf(c: Peer): string {
  const s = c.subject as unknown as Record<string, string | string[]> | undefined;
  const pick = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  return pick(s?.CN) ?? pick(s?.O) ?? "Unnamed certificate";
}

function chainOf(leaf: Peer): Cert[] {
  const out: Cert[] = [];
  const seen = new Set<string>();
  let c: Peer | undefined = leaf;
  while (c && c.fingerprint256 && !seen.has(c.fingerprint256)) {
    seen.add(c.fingerprint256);
    const next = c.issuerCertificate as Peer | undefined;
    const selfSigned = !next || next.fingerprint256 === c.fingerprint256;
    const key = keyOf(c);
    const s = c.subject as unknown as Record<string, string> | undefined;
    out.push({
      role: out.length === 0 ? "leaf" : selfSigned ? "root" : "intermediate",
      name: nameOf(c),
      org: s?.O,
      key,
      p256: key.curve === "P-256",
      expires: new Date(c.valid_to).toISOString(),
    });
    c = selfSigned ? undefined : next;
  }
  return out;
}

function handshake(host: string, ip: string, opts: tls.ConnectionOptions, ms: number) {
  return new Promise<tls.TLSSocket>((resolve, reject) => {
    const socket = tls.connect({ host: ip, port: 443, servername: host, rejectUnauthorized: false, ALPNProtocols: ["http/1.1"], ...opts });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new CheckError("timeout", `${host} took too long to answer.`));
    }, ms);
    socket.once("secureConnect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      socket.destroy();
      if (e.code === "ECONNREFUSED" || e.code === "ECONNRESET" || e.code === "EHOSTUNREACH") reject(new CheckError("refused", `${host} isn't accepting HTTPS connections.`));
      else reject(new CheckError("tls", e.message.split("\n")[0]));
    });
  });
}

// True if the server agrees to a key exchange that offers only the hybrid post-quantum group.
async function supportsPq(host: string, ip: string, ms: number): Promise<boolean> {
  try {
    const s = await handshake(host, ip, { ecdhCurve: PQ_GROUP, minVersion: "TLSv1.3" }, ms);
    s.destroy();
    return true;
  } catch (e) {
    // Some servers just hang up when offered only a group they don't know.
    if (e instanceof CheckError && (e.code === "tls" || e.code === "refused")) return false;
    throw e;
  }
}

export function judge(chain: Cert[], pq: boolean): { verdict: Verdict; culprit: Cert | null; leafP256: boolean } {
  const culprit = chain.find((c) => c.role !== "leaf" && c.p256) ?? null;
  const leafP256 = chain[0]?.p256 ?? false;
  const verdict: Verdict = culprit ? "blocked" : leafP256 || !pq ? "exposed" : "ready";
  return { verdict, culprit, leafP256 };
}

export async function check(input: string, ms = 8000): Promise<Result> {
  const host = normalizeHost(input);
  if (!host) throw new CheckError("invalid", "That doesn't look like a website address.");
  let ip: string;
  try {
    ip = await resolvePublic(host);
  } catch (e) {
    if (e instanceof CheckError) throw e;
    throw new CheckError("dns", `We couldn't find ${host}.`);
  }
  const [socket, pq] = await Promise.all([handshake(host, ip, {}, ms), supportsPq(host, ip, ms)]);
  const peer = socket.getPeerCertificate(true) as Peer;
  const protocol = socket.getProtocol();
  const trusted = socket.authorized;
  socket.destroy();
  if (!peer || !peer.fingerprint256) throw new CheckError("tls", `${host} didn't send a certificate.`);
  const chain = chainOf(peer);
  return { host, ip, checkedAt: new Date().toISOString(), protocol, trusted, chain, pq, ...judge(chain, pq) };
}

export function daysLeft(now = Date.now()): number {
  return Math.max(0, Math.ceil((DEADLINE - now) / 86_400_000));
}
