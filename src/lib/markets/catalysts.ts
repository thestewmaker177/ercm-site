// Market catalysts: earnings for covered names, scheduled US data
// releases, and central bank decisions.
//
// upcomingCatalysts  today and later, soonest first
// recentCatalysts    the last PAST_EVENT_DAYS days, newest first, each with
//                    a link to the official release
//
// Both are computed on every request from the market snapshot (refreshed
// automatically every 4 hours) and the market calendar file. Nothing is
// stored per event, nobody has to move an event from "upcoming" to
// "past", and anything older than the window simply drops off.

import { getCollection } from 'astro:content';
import { RELEASES, PAST_EVENT_DAYS, type CatalystKind } from './series';
import type { Snapshot } from './snapshot';
import { officialLink, epsResult, type EventLink } from './links';
import { todayIso, addDaysIso } from './time';

export interface Catalyst {
  date: string;           // YYYY-MM-DD
  kind: CatalystKind;
  label: string;
  detail?: string;        // e.g. "after close", "09:45 ET"
  ticker?: string;
  source: 'finnhub' | 'cms' | 'fred' | 'calendar';
  /** Official release, for events that have happened (or happen today). */
  link?: EventLink;
  /** Reported result, e.g. "EPS 4.21 vs 4.05 expected". Earnings only, when the feed has it. */
  result?: string;
}

// Same-day ordering: central banks first, then data, then earnings.
const PRIORITY: Record<CatalystKind, number> = { fomc: 0, boc: 0, 'us-cpi': 1, 'us-jobs': 1, 'us-pce': 2, 'us-gdp': 2, earnings: 3, other: 4 };

const HOUR: Record<string, string> = { bmo: 'before the open', amc: 'after the close', dmh: 'during market hours' };

const iso = (d: Date) => d.toISOString().slice(0, 10);

const resultsLink = (url?: string): Catalyst['link'] => (url ? { href: url, label: 'Results' } : undefined);

const sortSoonest = (a: Catalyst, b: Catalyst) => (a.date === b.date ? PRIORITY[a.kind] - PRIORITY[b.kind] : a.date < b.date ? -1 : 1);
const sortNewest = (a: Catalyst, b: Catalyst) => (a.date === b.date ? PRIORITY[a.kind] - PRIORITY[b.kind] : a.date > b.date ? -1 : 1);

export async function upcomingCatalysts(snapshot: Snapshot | null, opts: { now?: Date; days?: number } = {}): Promise<Catalyst[]> {
  const today = todayIso(opts.now);
  const until = addDaysIso(today, opts.days ?? 120);
  const out: Catalyst[] = [];

  // Earnings: CMS date wins if set and upcoming, otherwise Finnhub.
  const coverage = await getCollection('coverage', ({ data }) => !data.dropped);
  for (const { data: c } of coverage) {
    const manual = c.nextEarnings ? iso(c.nextEarnings) : undefined;
    const auto = snapshot?.earnings[c.ticker]?.data;
    const link = resultsLink(c.resultsUrl);
    if (manual && manual >= today) {
      out.push({ date: manual, kind: 'earnings', label: `${c.ticker} earnings`, ticker: c.ticker, detail: c.company, source: 'cms', link: manual === today ? link : undefined });
    } else if (auto && auto.date >= today) {
      const when = auto.hour ? HOUR[auto.hour] : undefined;
      out.push({ date: auto.date, kind: 'earnings', label: `${c.ticker} earnings`, ticker: c.ticker, detail: [c.company, when].filter(Boolean).join(', '), source: 'finnhub', link: auto.date === today ? link : undefined });
    }
  }

  // Scheduled US releases from FRED.
  for (const r of RELEASES) {
    for (const date of snapshot?.releases[r.key]?.data ?? []) {
      if (date >= today) out.push({ date, kind: r.kind, label: r.label, source: 'fred', link: date === today ? officialLink(r.kind, date) : undefined });
    }
  }

  // Central bank decisions from the CMS-edited calendar.
  for (const { data: e } of await getCollection('marketCalendar')) {
    const date = iso(e.date);
    if (date >= today) out.push({ date, kind: e.kind, label: e.label, detail: e.time, source: 'calendar', link: date === today ? officialLink(e.kind, date) : undefined });
  }

  return out.filter((c) => c.date <= until).sort(sortSoonest);
}

export async function recentCatalysts(snapshot: Snapshot | null, opts: { now?: Date; days?: number } = {}): Promise<Catalyst[]> {
  const today = todayIso(opts.now);
  const since = addDaysIso(today, -(opts.days ?? PAST_EVENT_DAYS));
  const inWindow = (d?: string): d is string => !!d && d >= since && d < today;
  const out: Catalyst[] = [];

  // Earnings. Finnhub's most recent report (with EPS) for names it covers;
  // the CMS date for Canadian-only names. During the first refresh after
  // this feature shipped, a "next" date that has just passed also counts.
  const coverage = await getCollection('coverage', ({ data }) => !data.dropped);
  for (const { data: c } of coverage) {
    const recent = snapshot?.recentEarnings?.[c.ticker]?.data;
    const staleNext = snapshot?.earnings[c.ticker]?.data;
    const manual = c.nextEarnings ? iso(c.nextEarnings) : undefined;
    const auto = inWindow(recent?.date) ? recent : inWindow(staleNext?.date) ? staleNext : undefined;
    const base = { kind: 'earnings' as const, label: `${c.ticker} earnings`, ticker: c.ticker, link: resultsLink(c.resultsUrl) };
    if (auto) {
      const when = auto.hour ? HOUR[auto.hour] : undefined;
      out.push({ ...base, date: auto.date, detail: [c.company, when].filter(Boolean).join(', '), source: 'finnhub', result: epsResult(auto) });
    } else if (inWindow(manual)) {
      out.push({ ...base, date: manual, detail: c.company, source: 'cms' });
    }
  }

  // US releases: the most recent occurrence links to the current release,
  // an older one in the window to the agency's archive.
  for (const r of RELEASES) {
    const past = (snapshot?.releases[r.key]?.data ?? []).filter(inWindow).sort();
    past.forEach((date, i) => out.push({ date, kind: r.kind, label: r.label, source: 'fred', link: officialLink(r.kind, date, i === past.length - 1) }));
  }

  // Central bank decisions.
  for (const { data: e } of await getCollection('marketCalendar')) {
    const date = iso(e.date);
    if (inWindow(date)) out.push({ date, kind: e.kind, label: e.label, detail: e.time, source: 'calendar', link: officialLink(e.kind, date) });
  }

  return out.sort(sortNewest);
}
