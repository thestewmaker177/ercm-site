// Builds the market snapshot: one JSON document holding everything
// the Markets pages show. Runs on the schedule in wrangler.jsonc.
//
// Failure rule: if a source fails, the PREVIOUS value for that item is
// kept with its ORIGINAL fetch time, and the error is recorded. Pages
// then show that item as delayed by its real age. Nothing is ever
// blanked or silently presented as fresh.

import { SERIES, OBS_LIMIT, RELEASES, PAST_EVENT_DAYS } from './series';
import { fredObservations, fredReleaseDates, valetObservations, finnhubEarnings, type Obs, type Earnings } from './sources';
import { addDaysIso } from './time';

/**
 * Bump whenever the snapshot gains or changes data. A snapshot made by an
 * older build is refreshed on the next visit after a deploy, instead of
 * waiting up to 4 hours for the schedule.
 *   1  original
 *   2  recent earnings + release dates from 30 days back (Past 30 days)
 */
export const SNAPSHOT_SHAPE = 2;

export interface Item<T> { data: T; fetchedAt: string; error?: string }

export interface RunLog { at: string; ok: number; failed: { what: string; message: string }[] }

export interface Snapshot {
  version: 1;
  shape?: number;                                       // SNAPSHOT_SHAPE of the build that made it (absent = 1)
  generatedAt: string;                                  // time of the latest run
  series: Record<string, Item<Obs[]>>;                  // key -> newest-first observations
  releases: Record<string, Item<string[]>>;             // release key -> dates from PAST_EVENT_DAYS ago onward
  earnings: Record<string, Item<Earnings | null>>;      // OUR ticker -> next earnings
  recentEarnings?: Record<string, Item<Earnings | null>>; // OUR ticker -> earnings reported in the last PAST_EVENT_DAYS (absent in older snapshots)
  runs: RunLog[];                                       // newest first, last 12
}

export interface BuildInput {
  fetchFn: typeof fetch;
  fredKey?: string;
  finnhubKey?: string;
  /** Our tickers mapped to the US symbol Finnhub knows them by. */
  earningsSymbols: Record<string, string>;
  today: string;                                        // YYYY-MM-DD
  now: string;                                          // ISO timestamp
  previous?: Snapshot | null;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

export async function buildSnapshot(input: BuildInput): Promise<Snapshot> {
  const { fetchFn, fredKey, finnhubKey, earningsSymbols, today, now, previous } = input;
  const failed: RunLog['failed'] = [];
  let ok = 0;

  const keep = <T>(prev: Item<T> | undefined, what: string, message: string): Item<T> | undefined => {
    failed.push({ what, message });
    return prev ? { ...prev, error: message } : undefined;
  };

  const series: Snapshot['series'] = {};
  const releases: Snapshot['releases'] = {};
  const earnings: Snapshot['earnings'] = {};
  const recentEarnings: NonNullable<Snapshot['recentEarnings']> = {};
  const lookBack = addDaysIso(today, -PAST_EVENT_DAYS);

  // ── FRED series: one request each, run in parallel ──
  const fredDefs = SERIES.filter((s) => s.source === 'fred');
  await Promise.all(fredDefs.map(async (s) => {
    try {
      if (!fredKey) throw new Error('FRED_API_KEY is not set');
      const obs = await fredObservations(fetchFn, fredKey, s.id, OBS_LIMIT[s.frequency]);
      if (!obs.length) throw new Error(`FRED ${s.id}: no observations`);
      series[s.key] = { data: obs, fetchedAt: now };
      ok++;
    } catch (e) {
      const kept = keep(previous?.series[s.key], s.key, errMsg(e));
      if (kept) series[s.key] = kept;
    }
  }));

  // ── Bank of Canada: daily and monthly series in two requests ──
  const valetDefs = SERIES.filter((s) => s.source === 'valet');
  for (const freq of ['daily', 'monthly'] as const) {
    const defs = valetDefs.filter((s) => (freq === 'daily' ? s.frequency !== 'monthly' : s.frequency === 'monthly'));
    if (!defs.length) continue;
    try {
      const byId = await valetObservations(fetchFn, defs.map((d) => d.id), freq === 'daily' ? 15 : 4);
      for (const d of defs) {
        if (byId[d.id]?.length) { series[d.key] = { data: byId[d.id], fetchedAt: now }; ok++; }
        else { const kept = keep(previous?.series[d.key], d.key, `Bank of Canada ${d.id}: no observations`); if (kept) series[d.key] = kept; }
      }
    } catch (e) {
      for (const d of defs) {
        const kept = keep(previous?.series[d.key], d.key, errMsg(e));
        if (kept) series[d.key] = kept;
      }
    }
  }

  // ── FRED scheduled release dates ──
  await Promise.all(RELEASES.map(async (r) => {
    try {
      if (!fredKey) throw new Error('FRED_API_KEY is not set');
      releases[r.key] = { data: await fredReleaseDates(fetchFn, fredKey, r.releaseId, lookBack), fetchedAt: now };
      ok++;
    } catch (e) {
      const kept = keep(previous?.releases[r.key], `release ${r.key}`, errMsg(e));
      if (kept) releases[r.key] = kept;
    }
  }));

  // ── Finnhub earnings for covered names with a US listing ──
  const to = addDaysIso(today, 120);
  await Promise.all(Object.entries(earningsSymbols).map(async ([ticker, symbol]) => {
    try {
      if (!finnhubKey) throw new Error('FINNHUB_API_KEY is not set');
      const { next, last } = await finnhubEarnings(fetchFn, finnhubKey, symbol, lookBack, today, to);
      earnings[ticker] = { data: next, fetchedAt: now };
      recentEarnings[ticker] = { data: last, fetchedAt: now };
      ok++;
    } catch (e) {
      const kept = keep(previous?.earnings[ticker], `earnings ${ticker}`, errMsg(e));
      if (kept) earnings[ticker] = kept;
      const prevRecent = previous?.recentEarnings?.[ticker];
      if (prevRecent) recentEarnings[ticker] = prevRecent;
    }
  }));

  const run: RunLog = { at: now, ok, failed };
  return {
    version: 1,
    shape: SNAPSHOT_SHAPE,
    generatedAt: now,
    series,
    releases,
    earnings,
    recentEarnings,
    runs: [run, ...(previous?.runs ?? [])].slice(0, 12),
  };
}
