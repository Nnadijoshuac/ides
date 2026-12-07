import type { Result } from "./check.ts";

export type Step = { title: string; body: string; code?: string };

// Who usually hands out a given intermediate, so people know whether to fix it themselves or ask their host.
function issuerHint(name: string, org?: string): string {
  const n = `${name} ${org ?? ""}`.toLowerCase();
  if (/\bwe[1-9]\b|google trust/.test(n))
    return "It comes from Google Trust Services. Cloudflare, Google Cloud and Firebase hand these out automatically, so if one of them manages your certificate, they have to swap it. Ask them for a date.";
  if (/cloudflare/.test(n)) return "It's Cloudflare's own CA, so Cloudflare has to swap it. Check your SSL/TLS dashboard or ask their support for a date.";
  if (/sectigo|usertrust|comodo/.test(n)) return "It comes from Sectigo. Ask Sectigo, or whoever sold you the certificate, to reissue it from an RSA or P-384 intermediate.";
  if (/digicert|geotrust|thawte|rapidssl/.test(n)) return "It comes from DigiCert. Ask them to reissue it from an RSA or P-384 intermediate.";
  if (/amazon/.test(n)) return "It comes from Amazon. Request a new certificate in ACM with an RSA or P-384 key and attach it to your load balancer or CloudFront.";
  if (/globalsign/.test(n)) return "It comes from GlobalSign. Ask them to reissue it from an RSA or P-384 intermediate.";
  if (/apple/.test(n)) return "It comes from Apple's own CA, so only Apple can swap it.";
  return "Ask whoever issues your certificate to reissue it from an intermediate that uses RSA or P-384.";
}

export function advise(r: Result): Step[] {
  const steps: Step[] = [];
  if (r.culprit) {
    steps.push({
      title: `Replace the certificate before 15 March 2027`,
      body: `Your chain runs through ${r.culprit.name}, which signs with a P-256 key. Chrome stops trusting it on that date and shows your visitors a full-page warning instead of your site. ${issuerHint(r.culprit.name, r.culprit.org)}`,
    });
    steps.push({
      title: "If you run your own certificates",
      body: "Let's Encrypt's P-384 and RSA chains are not affected. Renew with a P-384 key:",
      code: "certbot renew --force-renewal --key-type ecdsa --elliptic-curve secp384r1",
    });
  }
  if (r.leafP256) {
    steps.push({
      title: "Move your own key off P-256",
      body: "Chrome won't block a P-256 key on your own certificate, but Google asks site owners to move off it, and Let's Encrypt now suggests P-384 or RSA-3072 by default. Caddy users can set it once:",
      code: "{\n  key_type p384\n}",
    });
  }
  if (!r.pq) {
    steps.push({
      title: "Turn on post-quantum key exchange",
      body: "Your server doesn't accept X25519MLKEM768, the hybrid key exchange Chrome and Firefox already offer. Anyone recording your traffic today could decrypt it later. With OpenSSL 3.5 or newer, nginx needs one line:",
      code: "ssl_ecdh_curve X25519MLKEM768:X25519:secp384r1;",
    });
  }
  if (!steps.length) {
    steps.push({
      title: "Nothing to do for now",
      body: "No P-256 keys in your chain and your server already speaks hybrid post-quantum key exchange. Check again after every certificate renewal, since a new certificate can come from a different intermediate.",
    });
  }
  return steps;
}
