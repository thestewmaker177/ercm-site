// Quant Lab helpers: which indicators show where, and in what order.
import { getCollection, type CollectionEntry } from 'astro:content';
import { INDICATOR_STATUS } from './taxonomy';

export type Indicator = CollectionEntry<'indicators'>;

// Slugs that belong to fixed pages and can never be an indicator URL.
export const RESERVED_SLUGS = new Set(['methodology']);

// Grid order: published first, retired last.
const ORDER: Record<(typeof INDICATOR_STATUS)[number], number> = { Published: 0, 'In testing': 1, 'In development': 2, Retired: 3 };

/** Every non-draft indicator, including placeholders (they get their own page). */
export async function allIndicators(): Promise<Indicator[]> {
  const all = await getCollection('indicators', ({ data }) => !data.draft);
  for (const i of all) {
    if (RESERVED_SLUGS.has(i.id)) throw new Error(`Indicator "${i.data.name}" has the reserved URL /quant/${i.id}. Rename it.`);
  }
  return all;
}

/** Real indicators for the grid: no placeholders, sorted by status then newest. */
export async function gridIndicators(): Promise<Indicator[]> {
  return (await allIndicators())
    .filter((i) => !i.data.placeholder)
    .sort((a, b) => ORDER[a.data.status] - ORDER[b.data.status] || (b.data.date?.valueOf() ?? 0) - (a.data.date?.valueOf() ?? 0));
}

export const STATUS_STYLE: Record<string, string> = {
  Published: 'border-ink text-ink',
  'In testing': 'border-gold text-gold-ink',
  'In development': 'border-ink-2/50 text-ink-2',
  Retired: 'border-transparent text-ink-2 line-through',
};

export const VERDICT_STYLE: Record<string, string> = {
  Robust: 'text-pos',
  Mixed: 'text-gold-ink',
  'Not robust': 'text-neg',
  'Not yet tested': 'text-ink-2',
};
