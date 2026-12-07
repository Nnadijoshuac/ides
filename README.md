<a id="top"></a>

<h1 align="center">Ides</h1>

<p align="center">
  <strong>Thousands of websites could go red in Chrome on March 15. Is yours one of them?</strong><br>
  Type a website. In about a second you'll know if Chrome will block it, why, and how to fix it.
</p>

<p align="center">
  <a href="#run-it">Run it</a>
  &nbsp; · &nbsp;
  <a href="#the-list">The list</a>
  &nbsp; · &nbsp;
  <a href="#what-it-cant-see">What it can't see</a>
  &nbsp; · &nbsp;
  <a href="https://blog.google/security/keeping-https-connections-safe-in-chrome/">Chrome's announcement ↗</a>
</p>

<p align="center">
  <sub>NEXT.JS 16 &nbsp; / &nbsp; NODE 24 &nbsp; / &nbsp; OPENSSL 3.5 &nbsp; / &nbsp; ASCII</sub>
</p>

---

On December 3, 2026 the Chrome Security Team set a date. From **March 15, 2027**, Chrome stops trusting certificate authorities that sign with **ECDSA P-256**. Any site whose certificate chain runs through one gets a full-page warning instead of the site.

Chrome's note to certificate companies puts the size at about 25% of all certificates it trusts. Most of those expire before March 15 anyway, so sites get fixed when they renew, as long as the new certificate comes from a different intermediate. The ones that don't will go red.

The deadline came days after Anthropic and OpenAI said their models had found weaknesses in some of the cryptography that protects the web. P-256 is one of the most common kinds. Most site owners never picked it; their host did.

Ides answers one question for any site: **will Chrome still open it on March 15?**

## The list

We ran the check on 215 of the sites people bank, shop and work on, on December 7, 2026.

| | Sites | What it means |
| :--- | :---: | :--- |
| **Would be blocked** | **55** | A CA in the chain signs with P-256. Chrome shows a warning from March 15 unless the certificate is replaced. |
| Open, with fixes to make | 73 | No P-256 CA, but the site's own key is P-256 or it doesn't accept quantum-safe key exchange. |
| Safe | 87 | Neither problem. |
| Accept quantum-safe key exchange | 176 | The server agreed to X25519MLKEM768 when it was the only thing offered. |

Some of the 55: gmail.com, google.com, youtube.com, chatgpt.com, api.openai.com, api.anthropic.com, github.com, apple.com, coinbase.com, discord.com, shopify.com, notion.so, npmjs.com, cloudflare.com.

**47 of the 55 run through two Google Trust Services intermediates, WE1 and WE2.** When Google swaps those, most of the list is fixed at once. The full results, chain by chain, are in [`data/index.json`](data/index.json).

## How the check works

Three questions, asked live from the server to the site.

1. **Who vouches for it?** We open a TLS connection and read every certificate the server sends. If any certificate above the site's own uses a P-256 key, Chrome will block it. ([`judge`](src/lib/check.ts))
2. **What key does the site use itself?** Chrome won't block a P-256 key on the site's own certificate, but Google and Let's Encrypt both ask sites to move to P-384 or RSA.
3. **Is it ready for quantum computers?** We open a second connection that offers only `X25519MLKEM768`. If the server accepts, it already uses the hybrid key exchange Chrome and Firefox send by default.

Then [`advise`](src/lib/advice.ts) says who has to act (you, your host, or your CA) and gives the exact line to change for certbot, Caddy or nginx.

Before connecting, every address is resolved and checked against private, loopback and link-local ranges, and the connection goes to that exact address. The checker can't be pointed at anyone's internal network. ([`host.ts`](src/lib/host.ts))

## The padlock

The padlock on the page is a signed distance field raymarched once per character, 76 by 42, every frame, then shaded with a ten-step character ramp. When a site fails, the shackle lifts and swings open and the lock turns red. ([`Lock.tsx`](src/components/Lock.tsx))

## Run it

Node 24 or newer is required. Its OpenSSL 3.5 is what can offer ML-KEM.

```bash
pnpm install
pnpm dev                    # http://localhost:3200
pnpm check github.com       # one site, in the terminal
pnpm scan                   # re-run the list into data/index.json
pnpm test
```

```
github.com  BLOCKED  pq=false  TLSv1.3
  leaf         ECDSA P-256  github.com
  intermediate ECDSA P-256  Sectigo Public Server Authentication CA DV E36   <- distrusted
  intermediate ECDSA P-384  Sectigo Public Server Authentication Root E46
  root         ECDSA P-384  USERTrust ECC Certification Authority
```

## What it can't see

- It checks from one place. Big CDNs can serve different certificates by region or browser.
- It reports the chain the server sends. Chrome builds its own path from its own root list, which can differ.
- Google hasn't published what is wrong with P-256. Ides follows the rule Chrome announced and nothing more.
- The list is a snapshot from December 7, 2026. Each name on the site re-checks live.
- Results are cached for ten minutes, and each visitor gets 20 fresh checks a minute.

## Sources

- Chrome Security Team, [Keeping HTTPS connections safe in Chrome](https://blog.google/security/keeping-https-connections-safe-in-chrome/), December 3, 2026.
- Anthropic, [Joint statement from Anthropic and OpenAI on recent advances in cryptography](https://www.anthropic.com/news/joint-statement-cryptography).
- int08h, [Yes, P-256 is probably cooked](https://int08h.com/post/how-cooked-are-your-keys/), December 4, 2026, for the timeline.

---

<p align="center"><sub>Built by <a href="https://x.com/NnadiJoshuaC">Joshua Nnadi</a>.</sub></p>
