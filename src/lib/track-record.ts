// ─────────────────────────────────────────────────────────────
// TRACK RECORD METHOD: the published grading rules, in one place.
// The /research/track-record page prints these numbers and rules, and
// grades every call with the same functions, so the method shown and
// the method used can never differ.
// ─────────────────────────────────────────────────────────────

import type { Report } from './reports';

/** A Hold is directionally right if the move stays within +/- this %. */
export const HOLD_BAND_PCT = 10;

/** No hit rate is published until at least this many calls have closed. */
export const MIN_CLOSED_FOR_HIT_RATE = 10;

export type Verdict = 'right' | 'wrong';

/** Directional verdict on a closed call, from its price return in %. */
export function directional(call: Report['data']['call'], returnPct: number): Verdict {
  if (call === 'Buy') return returnPct > 0 ? 'right' : 'wrong';
  if (call === 'Sell') return returnPct < 0 ? 'right' : 'wrong';
  return Math.abs(returnPct) <= HOLD_BAND_PCT ? 'right' : 'wrong';
}

/** Did the close reach the target? Not applicable to Holds. */
export function targetReached(d: Report['data'], closePrice: number): boolean | null {
  if (d.call === 'Buy') return closePrice >= d.target;
  if (d.call === 'Sell') return closePrice <= d.target;
  return null;
}

/** The rules as printed on the page. */
export const METHOD: string[] = [
  'Every published report is a call, recorded at its price on the publication date. Example (placeholder) content is never included.',
  'A call closes on whichever comes first: the first close at or through the target, or the end of its horizon. The closing date and price are recorded once and not changed afterwards.',
  'Return is the price return in the listing currency, from the publication price to the closing price. It excludes dividends, currency moves and trading costs.',
  `A call is directionally right if the return has the sign the call implied: positive for a Buy, negative for a Sell, and within ±${HOLD_BAND_PCT}% for a Hold.`,
  `A hit rate is published only once ${MIN_CLOSED_FOR_HIT_RATE} calls have closed. Until then, calls are listed one by one so nobody mistakes a handful of outcomes for a record.`,
  'Published calls are never deleted. If a report is corrected, the correction is noted on the report.',
];
