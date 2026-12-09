// "Where our analysts go": entries from the placements collection, newest
// year first, then by firm. Empty while Site settings > "Show 'Where our
// analysts go'" is off, so nothing can render them.
import { getCollection, type CollectionEntry } from 'astro:content';
import { FEATURES } from './settings';

export type Placement = CollectionEntry<'placements'>;

export async function placements(): Promise<Placement[]> {
  if (!FEATURES.placements) return [];
  return (await getCollection('placements')).sort(
    (a, b) => b.data.year - a.data.year || a.data.firm.localeCompare(b.data.firm),
  );
}
