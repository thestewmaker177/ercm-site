// Shared report queries, so every page agrees on what "published" means.
import { getCollection, type CollectionEntry } from 'astro:content';

export type Report = CollectionEntry<'reports'>;

/** Published reports (drafts excluded), newest first. */
export async function publishedReports(): Promise<Report[]> {
  const all = await getCollection('reports', ({ data }) => !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

export const fmtPrice = (n: number, currency: string) =>
  `${currency} ${n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Implied move to target, in percent. */
export const impliedReturn = (price: number, target: number) => (target / price - 1) * 100;
