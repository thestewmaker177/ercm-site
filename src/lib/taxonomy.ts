// ─────────────────────────────────────────────────────────────
// Controlled vocabularies. The content schemas (src/content.config.ts)
// and the CMS dropdowns (src/lib/cms/config.ts) both read these, so a
// dropdown can never offer a value the site would reject.
// ─────────────────────────────────────────────────────────────

export const EXCHANGES = ['TSX', 'TSXV', 'CSE', 'NYSE', 'NASDAQ', 'Other'] as const;

// GICS sectors.
export const SECTORS = [
  'Energy',
  'Materials',
  'Industrials',
  'Consumer Discretionary',
  'Consumer Staples',
  'Health Care',
  'Financials',
  'Information Technology',
  'Communication Services',
  'Utilities',
  'Real Estate',
] as const;

// DECISION PENDING (Chase): absolute calls vs benchmark-relative calls.
// Changing this list later only means editing it here.
export const CALLS = ['Buy', 'Hold', 'Sell'] as const;

export const CURRENCIES = ['CAD', 'USD'] as const;

export const COVERAGE_STATUS = ['Active', 'Initiating', 'Dropped'] as const;

export const INDICATOR_STATUS = ['In development', 'In testing', 'Published', 'Retired'] as const;

export const MEMBER_STATUS = ['Current', 'Alumni'] as const;

export const EVENT_TYPES = ['Speaker', 'Workshop', 'Recruiting', 'Competition', 'Social', 'Other'] as const;
