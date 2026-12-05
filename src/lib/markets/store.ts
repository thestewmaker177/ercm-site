// Reading and refreshing the snapshot in Cloudflare KV.
// One key holds the whole snapshot. A short-lived lock key stops two
// refreshes (the schedule and a page visit) from running at once.

import { getCollection } from 'astro:content';
import { buildSnapshot, SNAPSHOT_SHAPE, type Snapshot } from './snapshot';
import { resilientFetch } from './sources';
import { pipelineFresh } from './freshness';
import { todayIso } from './time';
import { REFRESH_EVERY_HOURS } from './series';

export const SNAPSHOT_KEY = 'markets:snapshot:v1';
const LOCK_KEY = 'markets:refresh-lock';

export interface MarketEnv {
  MARKET_DATA: KVNamespace;
  FRED_API_KEY?: string;
  FINNHUB_API_KEY?: string;
}

export async function readSnapshot(kv: KVNamespace | undefined): Promise<Snapshot | null> {
  if (!kv) return null;
  try {
    return (await kv.get<Snapshot>(SNAPSHOT_KEY, 'json')) ?? null;
  } catch {
    return null;
  }
}

/**
 * Which of our covered tickers Finnhub's US earnings calendar can see:
 * US-listed names by their own ticker, Canadian names by their US
 * cross-listing. Names with neither rely on the CMS "next earnings" date.
 */
export async function earningsSymbols(): Promise<Record<string, string>> {
  const coverage = await getCollection('coverage', ({ data }) => !data.dropped);
  const map: Record<string, string> = {};
  for (const { data } of coverage) {
    if (['NYSE', 'NASDAQ'].includes(data.exchange)) map[data.ticker] = data.ticker;
    else if (data.usSymbol) map[data.ticker] = data.usSymbol;
  }
  return map;
}

/** Run a refresh now (schedule or bootstrap). Returns the new snapshot, or null if another refresh holds the lock. */
export async function refreshSnapshot(env: MarketEnv, fetchFn: typeof fetch = fetch): Promise<Snapshot | null> {
  const kv = env.MARKET_DATA;
  if (await kv.get(LOCK_KEY)) return null;
  await kv.put(LOCK_KEY, new Date().toISOString(), { expirationTtl: 120 });
  try {
    const now = new Date();
    const snapshot = await buildSnapshot({
      fetchFn: resilientFetch(fetchFn),
      fredKey: env.FRED_API_KEY,
      finnhubKey: env.FINNHUB_API_KEY,
      earningsSymbols: await earningsSymbols(),
      today: todayIso(now),
      now: now.toISOString(),
      previous: await readSnapshot(kv),
    });
    await kv.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
    return snapshot;
  } finally {
    await kv.delete(LOCK_KEY);
  }
}

/**
 * Self-healing: if the snapshot is missing or the scheduled runs have
 * stopped, a page visit kicks off a refresh in the background. The
 * visitor isn't delayed; the next visit sees fresh data.
 */
export async function refreshIfDue(env: MarketEnv, now = new Date()): Promise<void> {
  const snap = await readSnapshot(env.MARKET_DATA);
  const dueAfterH = REFRESH_EVERY_HOURS * 1.5;
  const age = snap ? (now.valueOf() - new Date(snap.generatedAt).valueOf()) / 3_600_000 : Infinity;
  // A run where something failed is retried by the next visit after 30
  // minutes, instead of waiting up to 4 hours for the schedule.
  const lastRunFailed = (snap?.runs?.[0]?.failed.length ?? 0) > 0;
  // Made by an older build (a deploy added data): refresh now.
  const outdated = (snap?.shape ?? 1) < SNAPSHOT_SHAPE;
  if (!snap || outdated || age > dueAfterH || !pipelineFresh(snap, now) || (lastRunFailed && age > 0.5)) await refreshSnapshot(env);
}
