// DEV TOOL, not a test. Writes a SYNTHETIC market snapshot for local
// development, built through the real buildSnapshot() with a fake network.
// Every number is invented. Run with:  npm run fixture
// then load it:  npx wrangler kv key put markets:snapshot:v1 --path .wrangler/fixture-snapshot.json --binding MARKET_DATA --local
import { describe, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { buildSnapshot } from '../src/lib/markets/snapshot';
import { SERIES } from '../src/lib/markets/series';

const RUN = !!process.env.MAKE_FIXTURE;

function series(id: string, freq: string, now: Date) {
  // Deterministic pseudo-random walk per series id.
  let seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) - 0.5;
  const base: Record<string, number> = { CPIAUCSL: 320, PCEPILFE: 128, CPILFESL: 330, INDPRO: 103, PAYEMS: 160000, UNRATE: 4.3, DFEDTARU: 3.75, DGS2: 3.5, DGS10: 4.1, T10Y2Y: 0.6, DCOILWTICO: 62, DHHNGSP: 3.4, BAMLH0A0HYM2: 3.1, DTWEXBGS: 121 };
  const out: { date: string; value: string }[] = [];
  let v = base[id] ?? 2;
  const n = freq === 'monthly' ? 30 : 15;
  for (let i = 0; i < n; i++) {
    const d = new Date(now);
    if (freq === 'monthly') { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1 - i); }
    else d.setUTCDate(d.getUTCDate() - 1 - i);
    out.push({ date: d.toISOString().slice(0, 10), value: v.toFixed(4) });
    v = freq === 'monthly' && ['CPIAUCSL', 'PCEPILFE', 'CPILFESL', 'INDPRO', 'PAYEMS'].includes(id)
      ? v / (1 + 0.0022 + rnd() * 0.002 + i * 0.00004) // older months lower, gently curving
      : v - rnd() * (v * 0.01);
  }
  return out;
}

describe.skipIf(!RUN)('fixture', () => {
  it('writes a synthetic snapshot', async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const fake = (async (url: string) => {
      const u = new URL(String(url));
      const json = (b: unknown) => new Response(JSON.stringify(b));
      if (u.pathname.endsWith('/series/observations')) {
        const id = u.searchParams.get('series_id')!;
        const def = SERIES.find((s) => s.id === id)!;
        let obs = series(id, def.frequency, now);
        if (id === 'DHHNGSP') obs = obs.map((o) => ({ ...o, date: new Date(Date.parse(o.date) - 20 * 86400000).toISOString().slice(0, 10) })); // source-delayed demo
        return json({ observations: obs });
      }
      if (u.pathname.endsWith('/release/dates')) {
        const add = (d: number) => new Date(now.valueOf() + d * 86400000).toISOString().slice(0, 10);
        const off: Record<string, number[]> = { '10': [-22, 8, 38], '50': [-1, 3, 31], '53': [-9, 20], '54': [-9, 24] };
        return json({ release_dates: (off[u.searchParams.get('release_id')!] ?? []).map((d) => ({ date: add(d) })) });
      }
      if (u.hostname.includes('bankofcanada')) {
        const ids = decodeURIComponent(u.pathname.split('/')[3]).split(',');
        const monthly = ids.includes('CPI_TRIM');
        const rows = series(ids[0], monthly ? 'monthly' : 'daily', now).slice(0, monthly ? 4 : 15).map((o, i) => ({
          d: o.date,
          ...Object.fromEntries(ids.map((id) => [id, { v: ({ V39079: 2.25, FXUSDCAD: 1.38 - i * 0.002, 'BD.CDN.2YR.DQ.YLD': 2.7 + i * 0.01, 'BD.CDN.10YR.DQ.YLD': 3.3 + i * 0.01, STATIC_TOTALCPICHANGE: 2.2 + i * 0.1, CPI_TRIM: 2.6 - i * 0.05, CPI_MEDIAN: 2.5 - i * 0.05 } as Record<string, number>)[id]?.toFixed(4) }])),
        }));
        return json({ observations: rows });
      }
      if (u.hostname.includes('finnhub')) {
        const sym = u.searchParams.get('symbol')!;
        const days = (sym.charCodeAt(0) * 7 + sym.length * 13) % 75 + 5;
        const day = (d: number) => new Date(now.valueOf() + d * 86400000).toISOString().slice(0, 10);
        const rows: object[] = [{ date: day(days), hour: days % 2 ? 'amc' : 'bmo', symbol: sym }];
        if (sym === 'RY') rows.push({ date: day(-2), hour: 'bmo', symbol: sym, epsActual: 3.91, epsEstimate: 3.78 }); // synthetic
        if (sym === 'NVDA') rows.push({ date: day(-10), hour: 'amc', symbol: sym, epsActual: 1.12, epsEstimate: 1.15 }); // synthetic
        return json({ earningsCalendar: rows });
      }
      return new Response('?', { status: 404 });
    }) as unknown as typeof fetch;

    const snap = await buildSnapshot({
      fetchFn: fake, fredKey: 'synthetic', finnhubKey: 'synthetic', today, now: now.toISOString(),
      earningsSymbols: { CNQ: 'CNQ', CVE: 'CVE', RY: 'RY', BN: 'BN', CNR: 'CNI', CP: 'CP', COST: 'COST', UNH: 'UNH', ISRG: 'ISRG', SHOP: 'SHOP', NVDA: 'NVDA', MSFT: 'MSFT' },
    });
    // Pipeline-delayed demo: pretend the dollar index last fetched 20 hours ago.
    snap.series.usd_broad.fetchedAt = new Date(now.valueOf() - 20 * 3600000).toISOString();
    snap.series.usd_broad.error = 'FRED DTWEXBGS: HTTP 503 (synthetic)';
    mkdirSync('.wrangler', { recursive: true });
    writeFileSync('.wrangler/fixture-snapshot.json', JSON.stringify(snap));
  });
});
