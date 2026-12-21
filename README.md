# UACMS website

The website for UACMS, the University of Alberta Capital Markets Society, a student group at the University of Alberta. It's a research publication and a toolset, not a brochure.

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
| `src/pages/` | Routes, one file per page. `/styleguide` is an internal, unindexed reference. |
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

1. GitHub: Settings > Developer settings > OAuth Apps > New OAuth App. Homepage URL is the site URL. Register **both** callback URLs:
   - `<site URL>/oauth/callback` (CMS login at `/admin`)
   - `<site URL>/oauth/callback/admin` (application reviewers at `/admin/applications`)

   Enter both exactly as written, with `/callback/` in the second one. Once an OAuth app has more than one redirect URI, GitHub matches each one exactly (no sub-paths), so `<site URL>/oauth/admin` (the sign-in *start* page) will NOT work and gives "The redirect_uri is not associated with this application".
2. Cloudflare: Workers & Pages > `ercm-site` > Settings > **Variables and Secrets** (the *runtime* variables). Add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, both as type **Secret**.
   - Not under *Build* variables: those exist only while the site is being built, and the login code runs later, on each request.
   - Not as type *Text*: plain-text variables are wiped by the next deploy; secrets are kept.
3. When the domain changes, update both URLs in the GitHub OAuth App.

## Publishing (no code)

Go to `/admin`, log in with GitHub (your account needs write access to this repo), fill in the form, and click Publish. The CMS commits a file to `main`; Cloudflare rebuilds and the page is live in about a minute or two. A report's web address is set from its publication month and ticker on first save (`/research/2027-01-cnq`) and never changes afterwards.

The CMS form enforces the same length limits as the site's schemas (it copies them automatically), so an entry that saves will build.

## Research section rules

- **Coverage** (not shown on the site for now; `/research/coverage` redirects to `/research`. The entries still drive earnings dates on the Markets calendar. To show the table again, see `src/components/research/CoverageTable.astro`): add a name in the CMS under Coverage. Its status is automatic: *Initiating* until its first report is published, then *Active*. Tick *Coverage dropped* to mark it Dropped. Call, target and latest report always come from the newest real report on that ticker.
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
| Earnings dates, Canadian-only names (TOU, ATD) | CMS: Coverage > *Next earnings date* | Dated entry; ignored once it passes |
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

## Analyst Program and applications

Everything about the program (cohort, dates, program size, analysts per sector, curriculum, criteria, FAQ, allowed email domains, retention) is edited in the CMS under **Site settings > Analyst Program** (`src/data/program.yml`). While *Details not final yet* is ticked, applications stay closed regardless of the dates.

The program's **phase** (`tba`, `upcoming`, `open`, `review`, `decided`) comes from those dates and drives the Join button, the program page and the form (`src/lib/settings.ts`).

**Applications** are stored in Cloudflare D1 (binding `APPLICATIONS`, created automatically on deploy; tables created on first use). Answers are one JSON record per application, so questions can change without a database change; the questions themselves live in `src/lib/applications/validate.ts`. The resume and cover letter are PDFs up to 1.5 MB each, stored in the same database, one row per file. The seven sectors are fixed in `src/lib/taxonomy.ts` and shared by coverage, reports, the People page and the form, where applicants rank all seven (Equity Research Analyst only). The form's first question is the role: Equity Research Analyst (the Analyst Program), or one of the other openings listed in Site settings > Analyst Program > Other openings (currently Quantitative Research Analyst and Economic Research Analyst). What changes by role is in `src/lib/applications/roles.ts`, matched on the role title: Only Equity applicants rank sectors; Economic applicants are asked about a sector instead of a company; Quantitative applicants skip the pitch, are asked how they backtest instead of for a market outlook, and can share up to 3 project files (1.5 MB each) and a link. One email can apply for every role; resubmitting for the same role replaces that application (table `applications_v3`, unique on cohort, email and role; any older `applications_v2` rows are moved across automatically as Equity Research Analyst, and rows saved under role names used before Dec 21, 2026 are renamed, see `RENAMED_ROLES`). Presidents are team members titled "President"; analysts are team members with a sector set.

**Confirmation email** (sent to each applicant after they apply, through Cloudflare Email Service; the `EMAIL` binding in `wrangler.jsonc`):
1. Cloudflare dashboard > Compute > Email Service > Email Sending > **Onboard Domain** > choose `uacms.ca` > Done. Cloudflare adds the DNS records itself (MX, SPF and DKIM on `cf-bounce.uacms.ca`, plus DMARC if none exists). Usually ready in 5 to 15 minutes.
2. Sending to applicants requires the **Workers Paid** plan (US$5 a month, 3,000 emails included). On the free plan Cloudflare only sends to addresses verified in your own account, so applicant emails fail and reviewers see why.
3. Optional: a variable `CONFIRMATION_FROM` to change the sender (default `UACMS Applications <applications@uacms.ca>`). Replies go to the contact email in Site settings.

Alternative without the paid plan: Resend's free plan (100 a day, 3,000 a month). Verify `uacms.ca` in Resend, add its DNS records in Cloudflare, and add the secret `RESEND_API_KEY`. If you also remove the `send_email` binding from `wrangler.jsonc`, the code uses Resend.

To check sending, open `/admin/applications`, expand **Send a test email** at the bottom, and send the confirmation email (sample details) to any address.

Until sending works, applications still go through: applicants see their reference on screen and the reviewer page shows why no email went out. A failed send never loses an application.

- The form at `/program/apply` works without JavaScript. The server checks the dates, the origin, a hidden spam field, a rate limit (60 per hour per connection) and every field (`src/lib/applications/validate.ts`).
- Applying again with the same email before the deadline replaces the earlier application.
- Applications are deleted automatically `retentionDays` after the decision date, by the 4-hourly job.

**Reviewing**: in the editor at `/admin`, click **Applications** at the bottom of the sidebar (the list opens in place of the entries, with an "Open in new tab" link), or go straight to `/admin/applications`. Either way, sign in with GitHub. Only usernames in `applicationReviewers` in `site.config.mjs` get in; reviewers need a free GitHub account but no access to this repo. You can list, read, download resumes and cover letters, export CSV, see whether each confirmation email was sent, and delete (for example on request). Sessions last 8 hours and are signed with a key derived from `GITHUB_CLIENT_SECRET`. The sidebar entry is added by a small script in `src/pages/admin.astro` (Decap has no API for extra sidebar items); the reviewer pages allow framing by this site only (`frame-ancestors 'self'`), and when signed out inside the editor they show a sign-in button that returns to `/admin?view=applications`.

**Date-driven rebuilds**: pre-built pages (like the Join button in the header) bake in the program phase. `/build-state.json` records the phase at build time; the hourly job compares it with the phase now and, if they differ, calls the Cloudflare Deploy Hook in `DEPLOY_HOOK_URL` (at most once every 2 hours). Setup: Workers & Pages > `ercm-site` > Settings > Builds > Deploy Hooks > create one for `main`, then add its URL as a runtime **Secret** named `DEPLOY_HOOK_URL`. To make something else date-driven, add it to `dateState()` in `src/lib/rebuild.ts`.

## Club pages

- **Team** and **Outcomes** come from the Team collection: *Current* members on `/about/team`, *Alumni* (with "Role held now") on `/about/outcomes`. Placeholder entries never appear.
- **Events** (`/connect/events`) render per request, so an event becomes "Past" (and its Register link disappears) on the day it ends.
- **Partners** come from the Partners collection; untick *Active* to hide one.
- **Contact** details and the **About** text are in **Site settings > Contact and About**. Empty fields are hidden, never faked.

## Quant Lab

- Indicators are added in the CMS under **Quant Lab indicators**. The grid at `/quant` shows every non-draft indicator except placeholders, ordered Published, In testing, In development, Retired.
- Each page follows a fixed order: what it measures, intuition, logic in plain English, parameters, chart and script, robustness. Robustness shows the verdict, the test date and version, and the results table pasted from the tester spreadsheet.
- TradingView widgets can only display built-in indicators, so each page uses an uploaded chart screenshot plus a link to the live script.
- `/quant/methodology` is edited in the CMS under **Quant Lab methodology** (`src/content/pages/methodology.md`). Every indicator page links to it.
- The example indicator (`example-moving-average-slope`) is a placeholder template. Delete it in the CMS when the first real indicator is published.

## Launch checklist (custom domain + search indexing)

1. **Buy the domain** in the same Cloudflare account: Domain Registration > Register Domains (`.ca` is supported, at registry price). A domain bought elsewhere works too: add it to Cloudflare as a site and switch its nameservers.
2. **Attach it to the site:** Workers & Pages > `ercm-site` > Settings > Domains & Routes > Add > Custom domain.
3. **In `site.config.mjs`:** set `url` to the new domain and `indexable` to `true`. Commit. This turns on `robots.txt` allow + sitemap, canonical URLs on the new domain, and removes the site-wide `noindex`.
4. **GitHub OAuth app:** change the Homepage URL and both callback URLs to the new domain: exactly `<site URL>/oauth/callback` and `<site URL>/oauth/callback/admin`.
5. **Check:** `/robots.txt`, `/sitemap.xml`, CMS login at `/admin`, reviewer login at `/admin/applications`.
6. Optional: submit `/sitemap.xml` in Google Search Console.

Placeholder pages (example reports, the example indicator, placeholder notes and events) always carry `noindex` and are left out of the sitemap, even after launch.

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
