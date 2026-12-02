# ERCM website

The website for ERCM (Equity Research & Capital Markets), a student group at the University of Alberta. It's a research publication and a toolset, not a brochure.

**Stack:** Astro 7, Tailwind 4, Decap CMS (Phase 1), hosted on Cloudflare Workers (free plan), deployed automatically from `main`.

## Running it locally

Requires Node 22.23.4 or newer.

```bash
npm install
npm run dev        # dev server at http://localhost:4321
npm run build      # production build into dist/
npx wrangler dev   # serve the build in Cloudflare's runtime at http://localhost:8787
```

## Where things live

| Path | What it is |
|---|---|
| `site.config.mjs` | **The one config file.** Repo owner/name, site URL, pre-launch indexing switch, recruiting switch. Change the repo owner here when the repo moves to a club account. |
| `src/styles/global.css` | Design tokens ("Ink & Gold") as CSS custom properties, base styles, house-rule utilities (`.num`, `.tile`, `.label`). |
| `src/lib/nav.ts` | The site map. Feeds the header, the footer and the placeholder pages. URLs here are permanent. |
| `src/lib/disclaimer.ts` | The standing disclaimer text. The only copy of it. |
| `src/components/` | Header, footer, wordmark, disclaimer, page header, placeholder frame, signed-change figure. |
| `src/layouts/BaseLayout.astro` | The page shell every route uses. |
| `src/pages/` | Routes. `[...stub].astro` generates a labelled placeholder for every page in `nav.ts` not yet built. `/styleguide` is an internal, unindexed reference. |
| `wrangler.jsonc` | Cloudflare Workers config: clean URLs, custom 404. |
| `public/` | Static files served as-is (favicon, robots.txt). |

## House rules (enforced in code)

- Gold `#C79A3A` is never used for text (2.44:1 contrast). Text gold is `--gold-ink` `#8D6C28`.
- Every number uses `.num` (IBM Plex Mono, tabular figures). Every table has tabular figures by default.
- Gains and losses always render through `<Change>`, which pairs colour with a sign and an arrow.
- No URL has a trailing slash. `/research/` and `/research.html` redirect to `/research`.
- No copyright year in the footer: it would go stale every January.
- Secrets (API keys) are never committed. They go in Cloudflare as encrypted variables.
