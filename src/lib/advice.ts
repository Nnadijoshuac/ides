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
  return "Ask whoever issues your certificate for one signed with RSA or P-384 instead.";
}

export function advise(r: Result): Step[] {
  const steps: Step[] = [];
  if (r.culprit) {
    steps.push({
      title: "Get a new certificate before March 15",
      body: `${r.culprit.name} vouches for your site with a P-256 key, and Chrome stops trusting those on March 15. ${issuerHint(r.culprit.name, r.culprit.org)}`,
    });
    steps.push({
      title: "Run your own certificates?",
      body: "Let's Encrypt's P-384 and RSA certificates aren't affected. Renew with this:",
      code: "certbot renew --force-renewal --key-type ecdsa --elliptic-curve secp384r1",
    });
  }
  if (r.leafP256) {
    steps.push({
      title: "Switch your own key",
      body: "Your own certificate uses P-256 too. Chrome won't block it for that, but Google and Let's Encrypt both ask sites to move to P-384. On Caddy it's one setting:",
      code: "{\n  key_type p384\n}",
    });
  }
  if (!r.pq) {
    steps.push({
      title: "Turn on quantum-safe encryption",
      body: "Chrome and Firefox already offer it, but your server doesn't accept it yet. Without it, someone recording your traffic today could read it years from now. On nginx with OpenSSL 3.5 or newer it's one line:",
      code: "ssl_ecdh_curve X25519MLKEM768:X25519:secp384r1;",
    });
  }
  if (!steps.length) {
    steps.push({
      title: "Nothing to do",
      body: "Check again after your next certificate renewal. A new certificate can come from a different issuer.",
    });
  }
  return steps;
}
