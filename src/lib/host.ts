import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Turns whatever people paste ("https://GitHub.com/login", "github.com:443") into a bare hostname.
export function normalizeHost(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^[^@]*@/, "");
  s = s.replace(/:\d+$/, "");
  s = s.replace(/\.$/, "");
  if (s.length > 253) return null;
  if (isIP(s)) return null;
  const label = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
  const parts = s.split(".");
  if (parts.length < 2 || !parts.every((p) => label.test(p) || /^xn--[a-z0-9-]+$/.test(p))) return null;
  if (/^\d+$/.test(parts[parts.length - 1])) return null;
  return s;
}

// We only ever connect to public addresses, so the checker can't be pointed at someone's internal network.
export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a >= 224) return false;
    return true;
  }
  const v = ip.toLowerCase();
  if (v === "::" || v === "::1") return false;
  if (v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb")) return false;
  if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("ff")) return false;
  if (v.startsWith("::ffff:")) return isPublicAddress(v.slice(7));
  if (v.startsWith("64:ff9b:")) return false;
  return true;
}

export async function resolvePublic(host: string): Promise<string> {
  const addrs = await lookup(host, { all: true });
  const ok = addrs.find((a) => a.family === 4 && isPublicAddress(a.address)) ?? addrs.find((a) => isPublicAddress(a.address));
  if (!ok) throw new CheckError("private", `${host} doesn't point to a public address.`);
  return ok.address;
}

export class CheckError extends Error {
  code: "invalid" | "dns" | "private" | "timeout" | "refused" | "tls";
  constructor(code: CheckError["code"], message: string) {
    super(message);
    this.code = code;
  }
}
