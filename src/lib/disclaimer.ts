// ─────────────────────────────────────────────────────────────
// STANDING DISCLAIMER: the only place this text exists.
// Rendered by src/components/Disclaimer.astro on every report page,
// every Quant Lab page and in the global footer. Edit wording here
// and it changes site-wide.
// ─────────────────────────────────────────────────────────────

export const DISCLAIMER_TITLE = 'Important disclosures';

/** Applies to the whole site. */
export const DISCLAIMER_BASE: string[] = [
  'ERCM publishes research and tools for educational purposes only. Nothing on this site is investment advice or a recommendation to buy, sell or hold any security.',
  'Neither ERCM nor its members are registered with any securities regulatory authority. ERCM and its members may hold positions in the securities discussed.',
  'Information is believed to be accurate as of the date of writing but is not guaranteed and may change without notice. Past performance does not guarantee future results.',
];

/** Per-report holdings line, built from the two checkboxes in the CMS. */
export function positionDisclosure(author: boolean, club: boolean): string {
  const at = 'At the date of publication,';
  if (author && club) return `${at} the author(s) and ERCM hold a position in the subject company.`;
  if (author) return `${at} the author(s) hold a position in the subject company. ERCM does not.`;
  if (club) return `${at} ERCM holds a position in the subject company. The author(s) do not.`;
  return `${at} neither the author(s) nor ERCM hold a position in the subject company.`;
}

/** Added on Quant Lab pages. */
export const DISCLAIMER_BACKTEST =
  'Backtested results are hypothetical. They are produced with the benefit of hindsight, do not reflect actual trading, and do not account for all costs, slippage or market conditions.';
