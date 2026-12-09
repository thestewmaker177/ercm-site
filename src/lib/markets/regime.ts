// ─────────────────────────────────────────────────────────────
// UACMS GROWTH / INFLATION REGIME: the published classification rule.
// The dashboard prints RULE below and plots classify(); both come from
// this file, so the method shown and the method used can't diverge.
//
// Idea: what moves markets is the DIRECTION of growth and inflation
// (accelerating or slowing), not their level. We measure direction as
// the change in each year-over-year rate over the last 3 months.
// ─────────────────────────────────────────────────────────────

import { transformSeries } from './freshness';
import type { Snapshot } from './snapshot';
import type { Obs } from './sources';

export const LOOKBACK_MONTHS = 3;
export const TRAIL_MONTHS = 6;

export const GROWTH_INPUTS = [
  { key: 'rg_indpro', label: 'US industrial production' },
  { key: 'us_payrolls_level', label: 'US nonfarm payrolls' },
] as const;
export const INFLATION_INPUTS = [
  { key: 'us_cpi', label: 'US headline CPI' },
  { key: 'rg_core_cpi', label: 'US core CPI' },
] as const;

export type Quadrant = 'Goldilocks' | 'Reflation' | 'Stagflation' | 'Deflation';

export const QUADRANTS: Record<Quadrant, { growth: 'up' | 'down'; inflation: 'up' | 'down'; blurb: string }> = {
  Goldilocks: { growth: 'up', inflation: 'down', blurb: 'Growth accelerating, inflation slowing.' },
  Reflation: { growth: 'up', inflation: 'up', blurb: 'Growth and inflation both accelerating.' },
  Stagflation: { growth: 'down', inflation: 'up', blurb: 'Growth slowing, inflation accelerating.' },
  Deflation: { growth: 'down', inflation: 'down', blurb: 'Growth and inflation both slowing.' },
};

export const RULE: string[] = [
  `Growth signal: for US industrial production and US nonfarm payrolls, take the year-over-year % change, then its change over the last ${LOOKBACK_MONTHS} months (in percentage points). The signal is the average of the two.`,
  `Inflation signal: the same calculation for US headline CPI and US core CPI.`,
  'A positive signal means accelerating; zero or negative means slowing.',
  'The quadrant follows from the two signs: Goldilocks (growth up, inflation down), Reflation (both up), Stagflation (growth down, inflation up), Deflation (both down).',
  `The latest month uses the newest month for which all four inputs are published. The trail shows the previous ${TRAIL_MONTHS - 1} months.`,
  'The rule is mechanical and US-based: it describes the backdrop, it does not forecast it.',
];

export interface RegimePoint { date: string; growth: number; inflation: number; quadrant: Quadrant }

export function quadrantOf(growth: number, inflation: number): Quadrant {
  if (growth > 0) return inflation > 0 ? 'Reflation' : 'Goldilocks';
  return inflation > 0 ? 'Stagflation' : 'Deflation';
}

/** Change in YoY over LOOKBACK months, keyed by date. */
function momentum(obs: Obs[]): Map<string, number> {
  const yoy = transformSeries({ transform: 'yoy' }, obs); // ascending
  const out = new Map<string, number>();
  for (let i = LOOKBACK_MONTHS; i < yoy.length; i++) out.set(yoy[i].date, yoy[i].value - yoy[i - LOOKBACK_MONTHS].value);
  return out;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Points (oldest first), up to TRAIL_MONTHS long. Empty if inputs are insufficient. */
export function regimeHistory(series: Record<string, Obs[] | undefined>): RegimePoint[] {
  const inputs = [...GROWTH_INPUTS, ...INFLATION_INPUTS].map((i) => series[i.key]);
  if (inputs.some((s) => !s || s.length < 12 + LOOKBACK_MONTHS + 1)) return [];
  const m = Object.fromEntries([...GROWTH_INPUTS, ...INFLATION_INPUTS].map((i) => [i.key, momentum(series[i.key]!)]));
  const dates = [...m[GROWTH_INPUTS[0].key].keys()].filter((d) =>
    [...GROWTH_INPUTS, ...INFLATION_INPUTS].every((i) => m[i.key].has(d)),
  ).sort();
  return dates.slice(-TRAIL_MONTHS).map((date) => {
    const growth = mean(GROWTH_INPUTS.map((i) => m[i.key].get(date)!));
    const inflation = mean(INFLATION_INPUTS.map((i) => m[i.key].get(date)!));
    return { date, growth, inflation, quadrant: quadrantOf(growth, inflation) };
  });
}

/** Regime inputs pulled from a snapshot. Payrolls are used as a level here (the tile shows the monthly change). */
export function regimeFromSnapshot(snapshot: Snapshot | null): RegimePoint[] {
  if (!snapshot) return [];
  return regimeHistory({
    rg_indpro: snapshot.series.rg_indpro?.data,
    us_payrolls_level: snapshot.series.us_payrolls?.data,
    us_cpi: snapshot.series.us_cpi?.data,
    rg_core_cpi: snapshot.series.rg_core_cpi?.data,
  });
}

/** Snapshot keys that feed the regime, for freshness checks. */
export const REGIME_SNAPSHOT_KEYS = ['rg_indpro', 'us_payrolls', 'us_cpi', 'rg_core_cpi'];
