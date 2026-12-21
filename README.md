# Scratch & Tell — digital scratch-off reveal cards

Make a scratch-off card (gender reveal, pregnancy announcement, bridesmaid proposal, proposal,
birthday/trip reveal, custom) and text the link. The recipient scratches realistic foil on their
phone, and when it's revealed they get confetti and a "make your own" link.

Static site with no build step and no framework. It's hosted on GitHub Pages in a subfolder:
https://oferaltman11-spec.github.io/scratch-off-reveal/

## Model: pay per card (SPEC model B), $3.99 USD
- Design + fully scratchable preview are free. The preview is watermarked "PREVIEW".
- The card lives in the URL fragment as `#g=` (JSON -> deflate-raw -> base64url). No database.
- `h` = first 16 hex chars of SHA-256(g). Checkout opens `LINKS.gift?client_reference_id=h`.
- Stripe returns to `?session_id=...`. The draft is restored from localStorage, then the site
  calls `POST {API}/gift {session_id,h,site}`. Up to the last 6 drafts are tried, so a
  re-design before paying still matches.
- Share link: `<site root>/view/#g=<g>&s=<session_id>`. The root is computed at runtime from the
  script URL, so it works in a subfolder or at a domain root.
- The viewer always renders. If the payment can't be confirmed, it adds a "Made with
  Scratch & Tell — make your own" banner. If the API is unreachable, it fails open.
- `?mockpay=1` on any page skips the API and Stripe (for local testing).

## Config (one place: top of `assets/core.js`)
```js
const SITE = 'scratch';
const API = 'https://wheel-access.riggewheel.workers.dev';
const LINKS = { gift: 'TODO_STRIPE_GIFT' };   // <- Stripe payment link, $3.99 one-time
```
While `LINKS.gift` starts with `TODO`, the buy button shows a "Checkout opens soon" toast.

Stripe payment link settings:
- Price: $3.99 USD, one-time.
- After payment, redirect to `https://oferaltman11-spec.github.io/scratch-off-reveal/?session_id={CHECKOUT_SESSION_ID}`
- `client_reference_id` is appended by the site.

## Files
- `index.html`: home page with the creator, plus SEO copy and FAQ.
- `gender-reveal/`, `pregnancy-announcement/`, `bridesmaid-proposal/`: keyword landing pages. Each has the full creator with that template preselected (`<body data-template=...>`). `?t=<template>` also works.
- `view/`: the recipient viewer (noindex). `?preview=1` is the creator's full-screen preview: watermark, no sharing, talks to the parent page via postMessage.
- `pricing/`, `privacy/`, `terms/`, `404.html` (computes its own base), `robots.txt`, `sitemap.xml`
- `assets/core.js`: config, the platform paywall client (copied inline), templates and themes, foil painter, scratch engine, confetti, WebAudio sound.
- `assets/creator.js`: creator UI, checkout and return flow, share dialog, "Your cards on this device".
- `assets/app.css`: all styles.
- `icon.png`, `apple-touch-icon.png`, `favicon-32.png`, `og.png`: original art made with Pillow.
- `_qa/` (gitignored): `gen_pages.py` regenerates index and the 3 landing pages (edit copy there, then run it), `gen_icons.py`, `qa.py` (Playwright), screenshots.

Note: the index and landing pages share `assets/*.js|css` rather than inlining, so 4 pages don't carry 4 copies of the tool.

## Canonical domain
Canonical, og:url, JSON-LD, sitemap and robots all use
`https://oferaltman11-spec.github.io/scratch-off-reveal`. To move to a custom domain,
search-replace that string (and re-run `_qa/gen_pages.py` after updating `DOMAIN` in it).

## Test locally
```
cd /home/claude/sites && python3 -m http.server 8765
python3 scratch/_qa/qa.py        # 390x844 touch + 1366x900 mouse, 34 checks
```
