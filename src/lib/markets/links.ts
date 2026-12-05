// Official links and result text for past calendar events. Kept free of
// Astro imports so it can be unit-tested.

import type { CatalystKind } from './series';
import type { Earnings } from './sources';

export interface EventLink { href: string; label: string }

/**
 * Official page for a macro event on a given date. Central bank links are
 * built from the date (both banks use a fixed address pattern). Agency
 * links go to the current release page; `latest` is false for an older
 * release in the window, which gets the agency's archive instead.
 */
export function officialLink(kind: CatalystKind, date: string, latest = true): EventLink | undefined {
  const [y, m] = date.split('-');
  switch (kind) {
    case 'boc': return { href: `https://www.bankofcanada.ca/${y}/${m}/fad-press-release-${date}/`, label: 'Press release' };
    case 'fomc': return { href: `https://www.federalreserve.gov/newsevents/pressreleases/monetary${date.replaceAll('-', '')}a.htm`, label: 'Statement' };
    case 'us-cpi': return { href: latest ? 'https://www.bls.gov/news.release/cpi.nr0.htm' : 'https://www.bls.gov/bls/news-release/cpi.htm', label: 'Release' };
    case 'us-jobs': return { href: latest ? 'https://www.bls.gov/news.release/empsit.nr0.htm' : 'https://www.bls.gov/bls/news-release/empsit.htm', label: 'Release' };
    case 'us-gdp': return { href: 'https://www.bea.gov/data/gdp/gross-domestic-product', label: 'Release' };
    case 'us-pce': return { href: 'https://www.bea.gov/data/income-saving/personal-income', label: 'Release' };
    default: return undefined;
  }
}

/** "EPS 4.21 vs 4.05 expected", from the feed's reported and consensus figures. */
export function epsResult(e: Earnings | null | undefined): string | undefined {
  if (!e || e.epsActual === undefined) return undefined;
  const a = e.epsActual.toFixed(2);
  return e.epsEstimate === undefined ? `EPS ${a}` : `EPS ${a} vs ${e.epsEstimate.toFixed(2)} expected`;
}

