// ─────────────────────────────────────────────────────────────
// MARKET DATA CATALOGUE. Every macro tile, and every input to the
// regime model, is defined once here: where it comes from, how often
// the source updates, how to display it, and how old its latest
// observation may be before the tile shows "delayed".
// Adding a tile = adding an entry. Nothing else to change.
// ─────────────────────────────────────────────────────────────

export type Source = 'fred' | 'valet';
export type Frequency = 'daily' | 'weekly' | 'monthly';

export interface SeriesDef {
  key: string;              // our name, used in KV and code
  source: Source;
  id: string;               // the source's series code
  label: string;
  group: 'canada' | 'us' | 'markets' | 'regime';
  frequency: Frequency;
  /** level = the value; yoy = % change vs 12 months earlier; diff = change vs prior obs. */
  transform: 'level' | 'yoy' | 'diff';
  unit: string;             // shown after the value
  decimals: number;
  scale?: number;           // multiply before display (e.g. % -> bp)
  /** How the tile's change line is expressed: pp = percentage points. */
  change: 'pp' | 'abs' | 'none';
  /** Tile shows "Source delayed" if the newest observation is older than this. */
  staleAfterDays: number;
  sourceUrl: string;
  tile: boolean;            // false = regime input only, no tile
  note?: string;
}

const fred = (id: string) => `https://fred.stlouisfed.org/series/${id}`;
// Links shown to readers go to the Bank of Canada's human-readable pages,
// not its Valet data API (which downloads raw JSON). Fetching uses its
// own URLs in sources.ts and is unaffected.
const BOC_PAGE = {
  policy: 'https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/',
  cpi: 'https://www.bankofcanada.ca/rates/price-indexes/cpi/',
  bonds: 'https://www.bankofcanada.ca/rates/interest-rates/canadian-bonds/',
  fx: 'https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/',
} as const;

// Thresholds: daily series allow for weekends and holidays; monthly
// series are published ~2-6 weeks after the month they describe.
const DAILY = 7, WEEKLY_EIA = 14, MONTHLY = 75;

export const SERIES: SeriesDef[] = [
  // ── Canada (Bank of Canada Valet, no key) ──
  { key: 'ca_policy', source: 'valet', id: 'V39079', label: 'BoC policy rate', group: 'canada', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: 10, sourceUrl: BOC_PAGE.policy, tile: true },
  { key: 'ca_cpi', source: 'valet', id: 'STATIC_TOTALCPICHANGE', label: 'CPI, year over year', group: 'canada', frequency: 'monthly', transform: 'level', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: BOC_PAGE.cpi, tile: true },
  { key: 'ca_cpi_trim', source: 'valet', id: 'CPI_TRIM', label: 'CPI-trim (core)', group: 'canada', frequency: 'monthly', transform: 'level', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: BOC_PAGE.cpi, tile: true },
  { key: 'ca_cpi_median', source: 'valet', id: 'CPI_MEDIAN', label: 'CPI-median (core)', group: 'canada', frequency: 'monthly', transform: 'level', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: BOC_PAGE.cpi, tile: true },
  { key: 'ca_2y', source: 'valet', id: 'BD.CDN.2YR.DQ.YLD', label: 'GoC 2-year yield', group: 'canada', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: DAILY, sourceUrl: BOC_PAGE.bonds, tile: true },
  { key: 'ca_10y', source: 'valet', id: 'BD.CDN.10YR.DQ.YLD', label: 'GoC 10-year yield', group: 'canada', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: DAILY, sourceUrl: BOC_PAGE.bonds, tile: true },
  { key: 'usdcad', source: 'valet', id: 'FXUSDCAD', label: 'USD/CAD', group: 'canada', frequency: 'daily', transform: 'level', unit: '', decimals: 4, change: 'abs', staleAfterDays: DAILY, sourceUrl: BOC_PAGE.fx, tile: true, note: 'Canadian dollars per US dollar' },

  // ── United States (FRED) ──
  { key: 'us_fedfunds', source: 'fred', id: 'DFEDTARU', label: 'Fed funds target (upper)', group: 'us', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: 10, sourceUrl: fred('DFEDTARU'), tile: true },
  { key: 'us_cpi', source: 'fred', id: 'CPIAUCSL', label: 'CPI, year over year', group: 'us', frequency: 'monthly', transform: 'yoy', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: fred('CPIAUCSL'), tile: true },
  { key: 'us_core_pce', source: 'fred', id: 'PCEPILFE', label: 'Core PCE, year over year', group: 'us', frequency: 'monthly', transform: 'yoy', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: fred('PCEPILFE'), tile: true },
  { key: 'us_unrate', source: 'fred', id: 'UNRATE', label: 'Unemployment rate', group: 'us', frequency: 'monthly', transform: 'level', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: fred('UNRATE'), tile: true },
  { key: 'us_payrolls', source: 'fred', id: 'PAYEMS', label: 'Payrolls, monthly change', group: 'us', frequency: 'monthly', transform: 'diff', unit: 'k', decimals: 0, change: 'none', staleAfterDays: MONTHLY, sourceUrl: fred('PAYEMS'), tile: true, note: 'Thousands of jobs added' },
  { key: 'us_2y', source: 'fred', id: 'DGS2', label: 'Treasury 2-year yield', group: 'us', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: DAILY, sourceUrl: fred('DGS2'), tile: true },
  { key: 'us_10y', source: 'fred', id: 'DGS10', label: 'Treasury 10-year yield', group: 'us', frequency: 'daily', transform: 'level', unit: '%', decimals: 2, change: 'pp', staleAfterDays: DAILY, sourceUrl: fred('DGS10'), tile: true },
  { key: 'us_2s10s', source: 'fred', id: 'T10Y2Y', label: '10-year minus 2-year', group: 'us', frequency: 'daily', transform: 'level', unit: 'pp', decimals: 2, change: 'pp', staleAfterDays: DAILY, sourceUrl: fred('T10Y2Y'), tile: true, note: 'Negative = inverted curve' },

  // ── Markets (FRED) ──
  { key: 'wti', source: 'fred', id: 'DCOILWTICO', label: 'WTI crude', group: 'markets', frequency: 'daily', transform: 'level', unit: 'USD/bbl', decimals: 2, change: 'abs', staleAfterDays: WEEKLY_EIA, sourceUrl: fred('DCOILWTICO'), tile: true, note: 'Source updates weekly' },
  { key: 'henryhub', source: 'fred', id: 'DHHNGSP', label: 'Henry Hub natural gas', group: 'markets', frequency: 'daily', transform: 'level', unit: 'USD/MMBtu', decimals: 2, change: 'abs', staleAfterDays: WEEKLY_EIA, sourceUrl: fred('DHHNGSP'), tile: true, note: 'Source updates weekly' },
  { key: 'hy_oas', source: 'fred', id: 'BAMLH0A0HYM2', label: 'US high-yield spread', group: 'markets', frequency: 'daily', transform: 'level', unit: 'bp', decimals: 0, scale: 100, change: 'abs', staleAfterDays: DAILY, sourceUrl: fred('BAMLH0A0HYM2'), tile: true, note: 'Option-adjusted spread over Treasuries' },
  { key: 'usd_broad', source: 'fred', id: 'DTWEXBGS', label: 'US dollar, broad index', group: 'markets', frequency: 'daily', transform: 'level', unit: '', decimals: 2, change: 'abs', staleAfterDays: WEEKLY_EIA, sourceUrl: fred('DTWEXBGS'), tile: true, note: 'Source updates weekly' },

  // ── Regime model inputs (monthly, no tiles of their own) ──
  { key: 'rg_indpro', source: 'fred', id: 'INDPRO', label: 'Industrial production', group: 'regime', frequency: 'monthly', transform: 'yoy', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: fred('INDPRO'), tile: false },
  { key: 'rg_core_cpi', source: 'fred', id: 'CPILFESL', label: 'Core CPI', group: 'regime', frequency: 'monthly', transform: 'yoy', unit: '%', decimals: 1, change: 'pp', staleAfterDays: MONTHLY, sourceUrl: fred('CPILFESL'), tile: false },
];

export const SERIES_BY_KEY = Object.fromEntries(SERIES.map((s) => [s.key, s])) as Record<string, SeriesDef>;

/** How many observations to request per frequency (monthly needs 12m back + regime trail). */
export const OBS_LIMIT: Record<Frequency, number> = { daily: 15, weekly: 15, monthly: 30 };

// ── Scheduled US data releases (FRED release calendar) ──
export interface ReleaseDef { key: string; releaseId: number; label: string; kind: CatalystKind }
export type CatalystKind = 'earnings' | 'us-cpi' | 'us-jobs' | 'us-gdp' | 'us-pce' | 'fomc' | 'boc' | 'other';

export const RELEASES: ReleaseDef[] = [
  { key: 'us_cpi', releaseId: 10, label: 'US CPI', kind: 'us-cpi' },
  { key: 'us_jobs', releaseId: 50, label: 'US jobs report', kind: 'us-jobs' },
  { key: 'us_gdp', releaseId: 53, label: 'US GDP', kind: 'us-gdp' },
  { key: 'us_pce', releaseId: 54, label: 'US PCE inflation', kind: 'us-pce' },
];

/** How far back the calendar's "Past 30 days" list reaches. Nothing older is fetched or kept. */
export const PAST_EVENT_DAYS = 30;

/** Refresh cadence, in words, for the status page. Must match wrangler.jsonc "crons". */
export const REFRESH_EVERY_HOURS = 4;
/** If the newest run is older than this, every tile shows "delayed". */
export const PIPELINE_MAX_AGE_HOURS = 12;
