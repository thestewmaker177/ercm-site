// Unit tests for the Markets data layer. Run: npm test
// All numbers below are synthetic test inputs, not market data.
import { describe, it, expect } from 'vitest';
import { transformSeries, tileView } from '../src/lib/markets/freshness';
import { quadrantOf, regimeHistory } from '../src/lib/markets/regime';
import { buildSnapshot, type Snapshot } from '../src/lib/markets/snapshot';
import { addDaysIso, daysBetween, relativeDays } from '../src/lib/markets/time';
import type { Obs } from '../src/lib/markets/sources';

/** Monthly series (newest first, like the APIs) from a start month and values. */
function monthly(start: string, values: number[]): Obs[] {
  const [y, m] = start.split('-').map(Number);
  return values.map((value, i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    return { date: d.toISOString().slice(0, 10), value };
  }).reverse();
}

describe('transformSeries', () => {
  it('computes year-over-year only from pairs exactly 12 months apart', () => {
    const obs = monthly('2025-01', Array.from({ length: 14 }, (_, i) => 100 + i)); // Jan 2025 .. Feb 2026
    const yoy = transformSeries({ transform: 'yoy' }, obs);
    expect(yoy.map((p) => p.date)).toEqual(['2026-01-01', '2026-02-01']);
    expect(yoy[0].value).toBeCloseTo((112 / 100 - 1) * 100, 10);
  });

  it('skips a year-over-year point when the month a year earlier is missing', () => {
    const obs = monthly('2025-01', Array.from({ length: 14 }, (_, i) => 100 + i)).filter((o) => o.date !== '2025-02-01');
    expect(transformSeries({ transform: 'yoy' }, obs).map((p) => p.date)).toEqual(['2026-01-01']);
  });

  it('computes monthly differences and applies scale', () => {
    expect(transformSeries({ transform: 'diff' }, monthly('2026-01', [100, 103, 101])).map((p) => p.value)).toEqual([3, -2]);
    expect(transformSeries({ transform: 'level', scale: 100 }, [{ date: '2026-01-02', value: 3.12 }])[0].value).toBeCloseTo(312);
  });
});

describe('tileView freshness', () => {
  const now = new Date('2026-12-02T20:00:00Z');
  const snap = (key: string, data: Obs[], fetchedAt: string): Snapshot => ({
    version: 1, generatedAt: fetchedAt, releases: {}, earnings: {}, runs: [],
    series: { [key]: { data, fetchedAt } },
  });

  it('is fresh when fetched recently and the source is current', () => {
    const v = tileView(snap('us_10y', [{ date: '2026-12-01', value: 4.1 }, { date: '2026-11-30', value: 4.0 }], '2026-12-02T18:00:00Z'), 'us_10y', now, '2026-12-02');
    expect(v.state).toBe('fresh');
    expect(v.change).toBeCloseTo(0.1);
  });

  it('is pipeline-delayed when our last fetch is older than the limit', () => {
    const v = tileView(snap('us_10y', [{ date: '2026-12-01', value: 4.1 }], '2026-12-01T00:00:00Z'), 'us_10y', now, '2026-12-02');
    expect(v.state).toBe('pipeline-delayed');
  });

  it('is source-delayed when the source has stopped publishing', () => {
    const v = tileView(snap('us_10y', [{ date: '2026-11-10', value: 4.1 }], '2026-12-02T18:00:00Z'), 'us_10y', now, '2026-12-02');
    expect(v.state).toBe('source-delayed');
  });

  it('treats a monthly observation dated the 1st as covering the whole month', () => {
    // October data published in November is not stale in early December.
    const v = tileView(snap('us_unrate', monthly('2026-09', [4.2, 4.3]), '2026-12-02T18:00:00Z'), 'us_unrate', now, '2026-12-02');
    expect(v.state).toBe('fresh');
  });

  it('is missing when there is no data at all', () => {
    expect(tileView(null, 'us_10y', now, '2026-12-02').state).toBe('missing');
  });
});

describe('regime', () => {
  it('maps signal signs to quadrants', () => {
    expect(quadrantOf(0.2, -0.1)).toBe('Goldilocks');
    expect(quadrantOf(0.2, 0.1)).toBe('Reflation');
    expect(quadrantOf(-0.2, 0.1)).toBe('Stagflation');
    expect(quadrantOf(-0.2, -0.1)).toBe('Deflation');
    expect(quadrantOf(0, 0)).toBe('Deflation'); // zero counts as slowing, per the rule
  });

  it('classifies accelerating growth with decelerating inflation as Goldilocks', () => {
    const n = 24;
    const accel = monthly('2025-01', Array.from({ length: n }, (_, i) => 100 * Math.pow(1.001 + i * 0.0002, i)));
    const decel = monthly('2025-01', Array.from({ length: n }, (_, i) => 100 * Math.pow(1.004 - i * 0.0001, i)));
    const h = regimeHistory({ rg_indpro: accel, us_payrolls_level: accel, us_cpi: decel, rg_core_cpi: decel });
    expect(h.length).toBeGreaterThan(0);
    expect(h.at(-1)!.growth).toBeGreaterThan(0);
    expect(h.at(-1)!.inflation).toBeLessThan(0);
    expect(h.at(-1)!.quadrant).toBe('Goldilocks');
  });

  it('returns nothing rather than guessing when history is too short', () => {
    const short = monthly('2026-01', [1, 2, 3]);
    expect(regimeHistory({ rg_indpro: short, us_payrolls_level: short, us_cpi: short, rg_core_cpi: short })).toEqual([]);
  });
});

describe('buildSnapshot failure handling', () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it('keeps the previous value with its original timestamp when a source fails', async () => {
    const previous: Snapshot = {
      version: 1, generatedAt: '2026-12-02T10:00:00Z', releases: {}, earnings: {}, runs: [],
      series: { us_10y: { data: [{ date: '2026-12-01', value: 4.1 }], fetchedAt: '2026-12-02T10:00:00Z' } },
    };
    const failingFetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    const s = await buildSnapshot({
      fetchFn: failingFetch, fredKey: 'k', finnhubKey: 'k', earningsSymbols: { MSFT: 'MSFT' },
      today: '2026-12-02', now: '2026-12-02T14:00:00Z', previous,
    });
    expect(s.generatedAt).toBe('2026-12-02T14:00:00Z');
    expect(s.series.us_10y.fetchedAt).toBe('2026-12-02T10:00:00Z'); // NOT refreshed
    expect(s.series.us_10y.error).toMatch(/503/);
    expect(s.runs[0].ok).toBe(0);
    expect(s.runs[0].failed.length).toBeGreaterThan(5);
  });

  it('records a missing API key as a failure instead of crashing', async () => {
    const s = await buildSnapshot({
      fetchFn: (async () => ok({ observations: [] })) as typeof fetch, earningsSymbols: {},
      today: '2026-12-02', now: '2026-12-02T14:00:00Z',
    });
    expect(s.runs[0].failed.some((f) => /FRED_API_KEY/.test(f.message))).toBe(true);
  });

  it('parses each provider format', async () => {
    const fetchFn = (async (url: string) => {
      const u = String(url);
      if (u.includes('fred/series/observations')) return ok({ observations: [{ date: '2026-12-01', value: '4.10' }, { date: '2026-11-30', value: '.' }] });
      if (u.includes('fred/release/dates')) return ok({ release_dates: [{ release_id: 10, date: '2026-12-10' }, { release_id: 10, date: '2026-11-13' }, { release_id: 10, date: '2026-10-01' }] });
      if (u.includes('bankofcanada')) return ok({ observations: [{ d: '2026-12-01', V39079: { v: '2.25' }, FXUSDCAD: { v: '1.3801' } }] });
      if (u.includes('finnhub')) return ok({ earningsCalendar: [{ date: '2027-01-28', hour: 'amc', quarter: 2, year: 2027, symbol: 'MSFT' }] });
      return new Response('?', { status: 404 });
    }) as unknown as typeof fetch;
    const s = await buildSnapshot({ fetchFn, fredKey: 'k', finnhubKey: 'k', earningsSymbols: { MSFT: 'MSFT' }, today: '2026-12-02', now: '2026-12-02T14:00:00Z' });
    expect(s.series.us_10y.data).toEqual([{ date: '2026-12-01', value: 4.1 }]); // "." dropped
    expect(s.releases.us_cpi.data).toEqual(['2026-12-10', '2026-11-13']);     // recent past kept for the calendar, older dropped
    expect(s.series.ca_policy.data[0]).toEqual({ date: '2026-12-01', value: 2.25 });
    expect(s.earnings.MSFT.data).toEqual({ date: '2027-01-28', hour: 'amc', quarter: 2, year: 2027 });
  });
});

describe('time helpers', () => {
  it('counts days and phrases them', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02');
    expect(relativeDays('2026-12-02', '2026-12-03')).toBe('tomorrow');
  });
});

describe('overall freshness uses the last SUCCESS, not the last attempt', () => {
  it('reports delayed when the latest run failed and the data is old', async () => {
    const { pipelineFresh, latestSuccessAt } = await import('../src/lib/markets/freshness');
    const s: Snapshot = {
      version: 1, generatedAt: '2026-12-02T20:00:00Z', releases: {}, earnings: {},
      runs: [{ at: '2026-12-02T20:00:00Z', ok: 0, failed: [{ what: 'x', message: 'down' }] }],
      series: { us_10y: { data: [{ date: '2026-12-01', value: 4 }], fetchedAt: '2026-12-02T02:00:00Z', error: 'down' } },
    };
    expect(latestSuccessAt(s)).toBe('2026-12-02T02:00:00Z');
    expect(pipelineFresh(s, new Date('2026-12-02T20:05:00Z'))).toBe(false); // 18h since data arrived
  });
});

describe('source links', () => {
  it('never send readers to a raw data API', async () => {
    const { SERIES } = await import('../src/lib/markets/series');
    for (const s of SERIES) {
      expect(s.sourceUrl, s.key).toMatch(/^https:\/\//);
      expect(s.sourceUrl, s.key).not.toMatch(/\/valet\/|\/json|api\./);
    }
  });
});

describe('resilientFetch', () => {
  const ok = () => new Response('{}', { status: 200 });
  it('retries a 503 once, then succeeds', async () => {
    const { resilientFetch } = await import('../src/lib/markets/sources');
    let calls = 0;
    const f = resilientFetch(async () => (++calls === 1 ? new Response('', { status: 503 }) : ok()), { pauseMs: 1 });
    expect((await f('https://x')).status).toBe(200);
    expect(calls).toBe(2);
  });
  it('does not retry a 400', async () => {
    const { resilientFetch } = await import('../src/lib/markets/sources');
    let calls = 0;
    const f = resilientFetch(async () => { calls++; return new Response('', { status: 400 }); }, { pauseMs: 1 });
    expect((await f('https://x')).status).toBe(400);
    expect(calls).toBe(1);
  });
  it('stops retrying when the budget is spent', async () => {
    const { resilientFetch } = await import('../src/lib/markets/sources');
    let calls = 0;
    const f = resilientFetch(async () => { calls++; throw new TypeError('network'); }, { pauseMs: 1, retryBudget: 2 });
    for (let i = 0; i < 5; i++) await f('https://x').catch(() => {});
    expect(calls).toBe(5 + 2);
  });
  it('never has more than maxConcurrent requests in flight', async () => {
    const { resilientFetch } = await import('../src/lib/markets/sources');
    let active = 0, peak = 0;
    const f = resilientFetch(async () => { peak = Math.max(peak, ++active); await new Promise((r) => setTimeout(r, 5)); active--; return ok(); }, { maxConcurrent: 4 });
    await Promise.all(Array.from({ length: 18 }, () => f('https://x')));
    expect(peak).toBe(4);
  });
});

describe('failedProviders', () => {
  it('names providers instead of counting items', async () => {
    const { failedProviders } = await import('../src/lib/markets/freshness');
    const run = { failed: [{ message: 'FRED DGS10: HTTP 503' }, { message: 'FRED release 10: timed out' }, { message: 'Finnhub RY: HTTP 429' }] };
    expect(failedProviders(run)).toEqual(['FRED', 'Finnhub']);
  });
});

describe('past events', () => {
  it('finnhubEarnings splits next and most recent in one call', async () => {
    const { finnhubEarnings } = await import('../src/lib/markets/sources');
    const fake = (async () => new Response(JSON.stringify({ earningsCalendar: [
      { date: '2026-12-03', hour: 'bmo', epsActual: 3.91, epsEstimate: 3.78 },
      { date: '2026-11-10', hour: 'amc', epsActual: 1.0, epsEstimate: null },
      { date: '2027-02-25', hour: 'bmo', epsActual: null, epsEstimate: 4.0 },
    ] }))) as unknown as typeof fetch;
    const r = await finnhubEarnings(fake, 'k', 'RY', '2026-11-05', '2026-12-05', '2027-04-01');
    expect(r.last).toMatchObject({ date: '2026-12-03', epsActual: 3.91, epsEstimate: 3.78 });
    expect(r.next).toMatchObject({ date: '2027-02-25' });
    expect(r.next?.epsActual).toBeUndefined();
  });

  it('builds official links from the date alone', async () => {
    const { officialLink } = await import('../src/lib/markets/links');
    expect(officialLink('boc', '2026-12-09')?.href).toBe('https://www.bankofcanada.ca/2026/12/fad-press-release-2026-12-09/');
    expect(officialLink('fomc', '2026-12-09')?.href).toBe('https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm');
    expect(officialLink('us-jobs', '2026-12-04')?.href).toContain('empsit.nr0.htm');
    expect(officialLink('us-jobs', '2026-11-06', false)?.href).toContain('/news-release/empsit.htm');
    expect(officialLink('earnings', '2026-12-03')).toBeUndefined();
  });

  it('formats EPS results honestly', async () => {
    const { epsResult } = await import('../src/lib/markets/links');
    expect(epsResult({ date: 'x', epsActual: 3.91, epsEstimate: 3.78 })).toBe('EPS 3.91 vs 3.78 expected');
    expect(epsResult({ date: 'x', epsActual: 1 })).toBe('EPS 1.00');
    expect(epsResult({ date: 'x', epsEstimate: 4 })).toBeUndefined();
  });

  it('describes past days in words', async () => {
    const { relativeDays } = await import('../src/lib/markets/time');
    expect(relativeDays('2026-12-05', '2026-12-04')).toBe('yesterday');
    expect(relativeDays('2026-12-05', '2026-12-02')).toBe('3 days ago');
  });
});

describe('snapshot shape', () => {
  it('new snapshots carry the current shape', async () => {
    const { buildSnapshot, SNAPSHOT_SHAPE } = await import('../src/lib/markets/snapshot');
    const fetchFn = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    const s = await buildSnapshot({ fetchFn, earningsSymbols: {}, today: '2026-12-05', now: '2026-12-05T19:00:00Z' });
    expect(s.shape).toBe(SNAPSHOT_SHAPE);
  });
});
