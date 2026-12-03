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
| `wrangler.jsonc` | Cloudflare Workers config: clean URLs, custom 404, and `run_worker_first` for routes that must run server code. |
| `public/` | Static files served as-is (favicon, robots.txt). CMS uploads land in `public/uploads/`. |
| `src/content.config.ts` | **The content model.** Schemas for reports, team, coverage, indicators, weekly notes and events. A file that breaks its schema fails the build, so it never reaches the live site. |
| `src/content/<collection>/` | The content itself, one file per entry, written by the CMS. |
| `src/lib/taxonomy.ts` | Dropdown values (exchanges, sectors, calls, statuses) shared by the schemas and the CMS. |
| `src/lib/cms/config.ts` | Decap CMS config, generated in code from `site.config.mjs` and `taxonomy.ts`. Pins the Decap version and its integrity hash. |
| `src/lib/cms/drift.ts` | Build-time check that every CMS field matches the schema, and vice versa. |
| `src/pages/admin.astro` | `/admin`, the editor. The only page that needs JavaScript. |
| `src/pages/oauth/` + `src/lib/server/oauth.ts` | The GitHub login bridge for the CMS. Runs on the Worker; needs `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` set as Cloudflare secrets (see below). |

## CMS login setup (one time)

1. GitHub: Settings > Developer settings > OAuth Apps > New OAuth App. Homepage URL is the site URL; callback URL is `<site URL>/oauth/callback`.
2. Cloudflare: Workers & Pages > `ercm-site` > Settings > **Variables and Secrets** (the *runtime* variables). Add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, both as type **Secret**.
   - Not under *Build* variables: those exist only while the site is being built, and the login code runs later, on each request.
   - Not as type *Text*: plain-text variables are wiped by the next deploy; secrets are kept.
3. When the domain changes, update both URLs in the GitHub OAuth App.

## Publishing (no code)

Go to `/admin`, log in with GitHub (your account needs write access to this repo), fill in the form, and click Publish. The CMS commits a file to `main`; Cloudflare rebuilds and the page is live in about a minute or two. A report's web address is set from its publication month and ticker on first save (`/research/2027-01-cnq`) and never changes afterwards.

The CMS form enforces the same length limits as the site's schemas (it copies them automatically), so an entry that saves will build.

## Research section rules

- **Coverage** (`/research/coverage`): add a name in the CMS under Coverage universe. Its status is automatic: *Initiating* until its first report is published, then *Active*. Tick *Coverage dropped* to mark it Dropped. Call, target and latest report always come from the newest real report on that ticker.
- **Placeholder content** (the *Example content* box) never counts: it is excluded from coverage and the track record.
- **Closing a call**: when a call reaches its target or its horizon ends, open the report in the CMS and fill in *Call closed on* and *Price at close* (and optionally a closing note). Do this once and don't change it afterwards. The track record grades it automatically using the rules in `src/lib/track-record.ts`.
- **Tables in reports**: in a markdown table, use `---:` under a column header to right-align numbers.

## Markets: live data

Nothing in Markets is maintained by hand. `/markets/status` shows every live item, its source, when it last updated and whether it is current.

| What | Source | How it updates |
|---|---|---|
| Macro tiles (Canada) | Bank of Canada Valet API (no key) | Scheduled job every 4 hours |
| Macro tiles (US, commodities, credit) | FRED (`FRED_API_KEY`) | Scheduled job every 4 hours |
| Regime quadrant | Computed from FRED monthly data | Recomputed on every page view from the stored data |
| US release dates (CPI, jobs, GDP, PCE) | FRED release calendar | Scheduled job every 4 hours |
| Earnings dates, US and cross-listed names | Finnhub (`FINNHUB_API_KEY`) | Scheduled job every 4 hours |
| Earnings dates, Canadian-only names (TOU, ATD) | CMS: Coverage universe > *Next earnings date* | Dated entry; ignored once it passes |
| Fed and Bank of Canada decision dates | CMS: Market calendar (`src/data/market-calendar.yml`) | Dated entries; top up once a year |
| Heatmaps, economic calendar | TradingView widgets | Live in the visitor's browser |

How the pipeline works:

- `src/worker.ts` exports a `scheduled` handler (cron in `wrangler.jsonc`) that builds one snapshot and saves it to the `MARKET_DATA` KV namespace. KV is created automatically on deploy.
- If a source fails, its previous values are kept **with their original timestamp**, so the tile's real age shows. Tiles are marked *delayed* if our last successful fetch is over 12 hours old, or if the source itself has stopped publishing (thresholds in `src/lib/markets/series.ts`).
- If scheduled runs ever stop, visiting a Markets page triggers a background refresh.
- The dashboard, calendar, status page and track record render on each request, so dates and countdowns are always computed against today.

Files: `src/lib/markets/series.ts` (every tile: source, cadence, staleness rule), `sources.ts` (one adapter per API), `snapshot.ts` (build and merge), `freshness.ts` (tile states), `regime.ts` (the published classification rule), `catalysts.ts`, `explainers.ts`, `widgets.ts` (TradingView settings).

### Local development with market data

```bash
npm test                    # unit tests
npm run fixture             # write a SYNTHETIC snapshot to .wrangler/
npx wrangler kv key put markets:snapshot:v1 --path .wrangler/fixture-snapshot.json --binding MARKET_DATA --local
npx wrangler dev --test-scheduled
curl "http://localhost:8787/cdn-cgi/handler/scheduled"   # fire the scheduled refresh
```

For real data locally, add `FRED_API_KEY` and `FINNHUB_API_KEY` to `.dev.vars` (never committed).

## Upgrading Decap

Change `DECAP_VERSION` in `src/lib/cms/config.ts`, then recompute `DECAP_SRI`:

```bash
npm pack decap-cms@<version> && tar xzf decap-cms-<version>.tgz package/dist/decap-cms.js
echo "sha384-$(openssl dgst -sha384 -binary package/dist/decap-cms.js | openssl base64 -A)"
```

## Moving the repo to a club account

1. Transfer the repo on GitHub.
2. Change `repo.owner` in `site.config.mjs`.
3. Create a new GitHub OAuth App under the club account and replace the two Cloudflare secrets.
4. Reconnect the Cloudflare build to the transferred repo.

## House rules (enforced in code)

- Gold `#C79A3A` is never used for text (2.44:1 contrast). Text gold is `--gold-ink` `#8D6C28`.
- Every number uses `.num` (IBM Plex Mono, tabular figures). Every table has tabular figures by default.
- Gains and losses always render through `<Change>`, which pairs colour with a sign and an arrow.
- No URL has a trailing slash. `/research/` and `/research.html` redirect to `/research`.
- No copyright year in the footer: it would go stale every January.
- Secrets (API keys) are never committed. They go in Cloudflare as encrypted variables.
