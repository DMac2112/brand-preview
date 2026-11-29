# Brand preview (v2 prototype)

Liquid-chrome brand-site prototype. Live: https://dmac2112.github.io/brand-preview/

- `?v=1|2|3` step-in variants, `?tune` metal controls.
- Source of truth: `Desktop\Websites\brand\proto\`; this repo is the published copy.
- Paper Shaders parts: Apache-2.0, see `licenses/`.

## whir.pl

Live: https://whir.pl/ . Served by the Cloudflare Worker `whir-pl` (static assets, `wrangler.jsonc`).

- **Files:** the published site is `whir/` (HTML, `_headers`, `_redirects`, `404.html`, `img/`, `fonts/`, `vendor/`, `travellers/`; its `README.md` is excluded from upload by `whir/.assetsignore`). Keep notes like this one outside `whir/`, since everything in it is public.
- **Local preview:** `npx -y wrangler@4 dev` (`python3 -m http.server` does not resolve extensionless links, `_redirects` or `_headers`).
- **Deploy:** `npx -y wrangler@4 deploy` from the repo root.
- **Caching:** HTML, CSS and JS are `max-age=0, must-revalidate`. `/fonts/*` is cached 1 year immutable, so a changed font needs a new file name. `/img/*` is cached 7 days. `/vendor/*` 30 days.
- **Images:** project cards use `img/*-960.webp` and `img/*-desktop.webp` (quality about 83).
- **CSP:** set in `whir/_headers` (self only, inline scripts and styles allowed). Anything new from another origin (analytics, embeds, Google Fonts) needs a CSP change and a consent banner first.
- **Privacy rule (read before adding ANY script, pixel, embed or font):** the page sets no cookies, runs no analytics and loads nothing from third-party servers (Instrument Sans is self-hosted in `fonts/`, Lenis in `vendor/`). localStorage keeps only the visitor's own choice (theme), which is strictly necessary for a feature the visitor asks for (art. 399 ust. 3 pkt 2 Prawa komunikacji elektronicznej), so no cookie banner is needed today. If you add analytics (GA, Meta Pixel, Hotjar), embeds (YouTube, Google Maps), chat widgets or Google Fonts, first add a consent banner that blocks them until the visitor agrees, and update `polityka-prywatnosci.html`. No consent = no tracking.
- **Pending cleanup:** the clear-storage block in `whir/legal.js` is dead code (the old cookie page is gone) and is queued for removal, together with the copy-switch / original-copy template in `whir/index.html`.
- **Status and checks:** `.overnight/WHIR-GOLIVE.md`, `bash .overnight/whir-verify.sh`.
