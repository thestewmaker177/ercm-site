// Upcoming catalysts: earnings for covered names, scheduled US data
// releases, and central bank decisions, merged and sorted by date.
// Everything here is a dated event, and anything in the past is dropped
// on every request, so the list can never show a stale entry.

import { getCollection } from 'astro:content';
import { RELEASES, type CatalystKind } from './series';
import type { Snapshot } from './snapshot';
import { todayIso, addDaysIso } from './time';

export interface Catalyst {
  date: string;           // YYYY-MM-DD
  kind: CatalystKind;
  label: string;
  detail?: string;        // e.g. "after close", "09:45 ET"
  ticker?: string;
  source: 'finnhub' | 'cms' | 'fred' | 'calendar';
}

// Same-day ordering: central banks first, then data, then earnings.
const PRIORITY: Record<CatalystKind, number> = { fomc: 0, boc: 0, 'us-cpi': 1, 'us-jobs': 1, 'us-pce': 2, 'us-gdp': 2, earnings: 3, other: 4 };

const HOUR: Record<string, string> = { bmo: 'before the open', amc: 'after the close', dmh: 'during market hours' };

const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function upcomingCatalysts(snapshot: Snapshot | null, opts: { now?: Date; days?: number } = {}): Promise<Catalyst[]> {
  const today = todayIso(opts.now);
  const until = addDaysIso(today, opts.days ?? 120);
  const out: Catalyst[] = [];

  // Earnings: CMS date wins if set and upcoming, otherwise Finnhub.
  const coverage = await getCollection('coverage', ({ data }) => !data.dropped);
  for (const { data: c } of coverage) {
    const manual = c.nextEarnings ? iso(c.nextEarnings) : undefined;
    const auto = snapshot?.earnings[c.ticker]?.data;
    if (manual && manual >= today) {
      out.push({ date: manual, kind: 'earnings', label: `${c.ticker} earnings`, ticker: c.ticker, detail: c.company, source: 'cms' });
    } else if (auto && auto.date >= today) {
      const when = auto.hour ? HOUR[auto.hour] : undefined;
      out.push({ date: auto.date, kind: 'earnings', label: `${c.ticker} earnings`, ticker: c.ticker, detail: [c.company, when].filter(Boolean).join(', '), source: 'finnhub' });
    }
  }

  // Scheduled US releases from FRED.
  for (const r of RELEASES) {
    for (const date of snapshot?.releases[r.key]?.data ?? []) {
      if (date >= today) out.push({ date, kind: r.kind, label: r.label, source: 'fred' });
    }
  }

  // Central bank decisions from the CMS-edited calendar.
  for (const { data: e } of await getCollection('marketCalendar')) {
    const date = iso(e.date);
    if (date >= today) out.push({ date, kind: e.kind, label: e.label, detail: e.time, source: 'calendar' });
  }

  return out
    .filter((c) => c.date <= until)
    .sort((a, b) => (a.date === b.date ? PRIORITY[a.kind] - PRIORITY[b.kind] : a.date < b.date ? -1 : 1));
}
