// Club events: upcoming vs past is decided per request (pages render on
// the server), so an event moves to "Past" on the day it ends.
import { getCollection, type CollectionEntry } from 'astro:content';
export type ClubEvent = CollectionEntry<'events'>;

export async function splitEvents(now = new Date()) {
  const all = await getCollection('events', ({ data }) => !data.draft);
  const ends = (e: ClubEvent) => e.data.endDate ?? new Date(e.data.date.valueOf() + 2 * 3_600_000);
  const upcoming = all.filter((e) => ends(e) >= now).sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf());
  const past = all.filter((e) => ends(e) < now).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  return { upcoming, past, isPast: (e: ClubEvent) => ends(e) < now };
}

export const fmtEventDate = (d: Date) =>
  d.toLocaleString('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
