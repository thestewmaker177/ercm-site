// ─────────────────────────────────────────────────────────────
// Controlled vocabularies. The content schemas (src/content.config.ts)
// and the CMS dropdowns (src/lib/cms/config.ts) both read these, so a
// dropdown can never offer a value the site would reject.
// ─────────────────────────────────────────────────────────────

export const EXCHANGES = ['TSX', 'TSXV', 'CSE', 'NYSE', 'NASDAQ', 'Other'] as const;

// UACMS sectors, in display order (Dec 2026). One list for the whole
// site: coverage, reports, research filters, team (analysts), the
// program page and the application form all read it.
export const SECTORS = [
  'Technology, Media & Telecom',
  'Financial Institutions',
  'Metals & Mining',
  'Industrials',
  'Consumers',
  'Healthcare',
  'Energy & Utilities',
] as const;
export type Sector = (typeof SECTORS)[number];

// The role title that puts a team member at the top of the program
// structure (/about/team). Presidents show no sector.
export const PRESIDENT_ROLE = 'President';

// Absolute calls (decided Dec 2026). Graded per src/lib/track-record.ts.
export const CALLS = ['Buy', 'Hold', 'Sell'] as const;

export const CURRENCIES = ['CAD', 'USD'] as const;

// Coverage status is derived, not entered: see src/lib/coverage.ts.
export const COVERAGE_STATUS = ['Initiating', 'Active', 'Dropped'] as const;

export const INDICATOR_STATUS = ['In development', 'In testing', 'Published', 'Retired'] as const;

// How the TradingView script is published.
export const INDICATOR_ACCESS = ['Open source', 'Protected', 'Invite-only'] as const;

// Overall robustness verdict, per the Quant Lab methodology page.
export const ROBUSTNESS_VERDICTS = ['Not yet tested', 'Robust', 'Mixed', 'Not robust'] as const;

export const MEMBER_STATUS = ['Current', 'Alumni'] as const;

export const EVENT_TYPES = ['Speaker', 'Workshop', 'Recruiting', 'Competition', 'Social', 'Other'] as const;
