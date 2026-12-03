// Turns raw snapshot data into what a tile shows, and decides whether
// the tile is fresh or delayed. This is the code behind the hard rule:
// a number is never shown as current when it isn't.

import { SERIES_BY_KEY, PIPELINE_MAX_AGE_HOURS, type SeriesDef } from './series';
import type { Snapshot } from './snapshot';
import type { Obs } from './sources';
import { daysBetween } from './time';

export type TileState =
  | 'fresh'
  | 'source-delayed'    // our pipeline is fine, but the source hasn't published new data in too long
  | 'pipeline-delayed'  // our last successful fetch of this item is too old
  | 'missing';          // never fetched successfully

export interface TileView {
  def: SeriesDef;
  state: TileState;
  value?: number;       // transformed and scaled
  change?: number;      // vs previous point, in display units
  asOf?: string;        // date of the newest observation used
  fetchedAt?: string;
  error?: string;
}

/** Ascending (oldest first) copy. */
const asc = (obs: Obs[]) => [...obs].sort((a, b) => (a.date < b.date ? -1 : 1));

/** Month difference between two YYYY-MM-DD dates. */
function monthsApart(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));
}

/**
 * Apply a series' transform. Returns ascending points.
 * yoy only uses pairs exactly 12 months apart, so a missing month can
 * never produce a wrong year-over-year figure.
 */
export function transformSeries(def: Pick<SeriesDef, 'transform' | 'scale'>, obs: Obs[]): Obs[] {
  const a = asc(obs);
  const scale = def.scale ?? 1;
  if (def.transform === 'level') return a.map((o) => ({ date: o.date, value: o.value * scale }));
  if (def.transform === 'diff') {
    const out: Obs[] = [];
    for (let i = 1; i < a.length; i++) out.push({ date: a[i].date, value: (a[i].value - a[i - 1].value) * scale });
    return out;
  }
  const byDate = new Map(a.map((o) => [o.date, o.value]));
  const out: Obs[] = [];
  for (const o of a) {
    const y = Number(o.date.slice(0, 4)) - 1;
    const prior = byDate.get(`${y}${o.date.slice(4)}`);
    if (prior !== undefined && prior !== 0 && monthsApart(`${y}${o.date.slice(4)}`, o.date) === 12) {
      out.push({ date: o.date, value: (o.value / prior - 1) * 100 * scale });
    }
  }
  return out;
}

export function tileView(snapshot: Snapshot | null, key: string, now: Date, today: string): TileView {
  const def = SERIES_BY_KEY[key];
  const item = snapshot?.series[key];
  if (!item || !item.data.length) return { def, state: 'missing', error: item?.error };

  const points = transformSeries(def, item.data);
  const last = points.at(-1);
  if (!last) return { def, state: 'missing', fetchedAt: item.fetchedAt, error: item.error ?? 'Not enough history to compute' };
  const prev = points.at(-2);

  const fetchedAgeH = (now.valueOf() - new Date(item.fetchedAt).valueOf()) / 3_600_000;
  const obsAgeDays = daysBetween(last.date, today);

  // For monthly data the observation date is the START of the month it
  // describes, so measure staleness from the month's end.
  const effectiveAge = def.frequency === 'monthly' ? obsAgeDays - 30 : obsAgeDays;

  const state: TileState =
    fetchedAgeH > PIPELINE_MAX_AGE_HOURS ? 'pipeline-delayed'
    : effectiveAge > def.staleAfterDays ? 'source-delayed'
    : 'fresh';

  return {
    def,
    state,
    value: last.value,
    change: def.change === 'none' || !prev ? undefined : last.value - prev.value,
    asOf: last.date,
    fetchedAt: item.fetchedAt,
    error: item.error,
  };
}

/**
 * When data last ARRIVED, as opposed to when we last TRIED. A run where
 * every source failed still updates generatedAt, so judging freshness
 * by generatedAt would show old data as current. This uses the newest
 * successful fetch of any series instead.
 */
export function latestSuccessAt(snapshot: Snapshot | null): string | undefined {
  if (!snapshot) return undefined;
  const times = Object.values(snapshot.series).map((s) => s.fetchedAt).sort();
  return times.at(-1);
}

/** Is the data as a whole recent enough to trust? */
export function pipelineFresh(snapshot: Snapshot | null, now: Date): boolean {
  const at = latestSuccessAt(snapshot);
  if (!at) return false;
  return (now.valueOf() - new Date(at).valueOf()) / 3_600_000 <= PIPELINE_MAX_AGE_HOURS;
}

/** Providers that failed in a run, e.g. ["FRED"], for plain-language status lines. */
export function failedProviders(run: { failed: { message: string }[] } | undefined): string[] {
  const names = new Set<string>();
  for (const f of run?.failed ?? []) {
    const m = f.message;
    names.add(m.startsWith('FRED') ? 'FRED' : m.startsWith('Bank of Canada') ? 'the Bank of Canada' : /finnhub/i.test(m) ? 'Finnhub' : 'a data source');
  }
  return [...names];
}
