// Shared report logic, so every page agrees on what "published",
// "real", "open" and "closed" mean.
import { getCollection, type CollectionEntry } from 'astro:content';
import { FEATURES } from './settings';

export type Report = CollectionEntry<'reports'>;

/**
 * Published reports (drafts excluded), newest first. Includes placeholders.
 * Empty while Site settings > "Show published research" is off, so no page
 * can list or link to a report.
 */
export async function publishedReports(): Promise<Report[]> {
  if (!FEATURES.research) return [];
  const all = await getCollection('reports', ({ data }) => !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/**
 * Real research only: published and NOT placeholder. Coverage status,
 * latest call/target and the track record use only these, so example
 * content can never show up as a real call.
 */
export async function realReports(): Promise<Report[]> {
  return (await publishedReports()).filter((r) => !r.data.placeholder);
}

// ── Dates (all report dates are calendar dates, stored as UTC midnight) ──
export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const fmtShortDate = (d: Date) =>
  d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export function addMonths(d: Date, months: number): Date {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
  // Jan 31 + 1 month -> last day of Feb, not Mar 3.
  if (r.getUTCDate() !== d.getUTCDate()) r.setUTCDate(0);
  return r;
}

// ── Numbers ──
export const fmtNumber = (n: number) =>
  n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtPrice = (n: number, currency: string) => `${currency} ${fmtNumber(n)}`;

/** Percentage move from `from` to `to`. */
export const pctChange = (from: number, to: number) => (to / from - 1) * 100;

// ── Call status ──
export type CallStatus =
  | { kind: 'open'; horizonEnd: Date }
  | { kind: 'pending'; horizonEnd: Date } // horizon passed, outcome not yet recorded
  | { kind: 'closed'; horizonEnd: Date; closedOn: Date; closePrice: number; returnPct: number };

/**
 * Where a call stands. `today` is the build date. The site rebuilds on
 * every publish (and daily from Phase 3), so "open" flips to "pending"
 * on its own when the horizon passes.
 */
export function callStatus(r: Report, today = new Date()): CallStatus {
  const d = r.data;
  const horizonEnd = addMonths(d.date, d.horizonMonths);
  if (d.closedOn && d.closePrice) {
    return { kind: 'closed', horizonEnd, closedOn: d.closedOn, closePrice: d.closePrice, returnPct: pctChange(d.priceAtPublication, d.closePrice) };
  }
  return today > horizonEnd ? { kind: 'pending', horizonEnd } : { kind: 'open', horizonEnd };
}

/** Is this the first real report on its ticker (an initiation)? */
export function isInitiation(r: Report, all: Report[]): boolean {
  return !all.some((o) => o.data.ticker === r.data.ticker && o.data.date < r.data.date && o.data.placeholder === r.data.placeholder);
}
