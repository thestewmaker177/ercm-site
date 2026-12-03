// The coverage universe: each covered name joined with its newest real
// report. Status, call and target are derived here, never typed in.
import { getCollection, getEntries, type CollectionEntry } from 'astro:content';
import { realReports, type Report } from './reports';
import { SECTORS, type COVERAGE_STATUS } from './taxonomy';

export type CoverageStatus = (typeof COVERAGE_STATUS)[number];

export interface CoverageRow {
  entry: CollectionEntry<'coverage'>;
  status: CoverageStatus;
  latest?: Report;
  reportCount: number;
  analysts: string[];
}

export async function coverageRows(): Promise<CoverageRow[]> {
  const [entries, reports] = await Promise.all([getCollection('coverage'), realReports()]);
  const rows: CoverageRow[] = [];
  for (const entry of entries) {
    const mine = reports.filter((r) => r.data.ticker === entry.data.ticker); // newest first
    const analysts = (await getEntries(entry.data.analysts)).map((a) => a.data.name);
    rows.push({
      entry,
      latest: mine[0],
      reportCount: mine.length,
      analysts,
      status: entry.data.dropped ? 'Dropped' : mine.length ? 'Active' : 'Initiating',
    });
  }
  // Sector in GICS order, then ticker.
  return rows.sort(
    (a, b) =>
      SECTORS.indexOf(a.entry.data.sector) - SECTORS.indexOf(b.entry.data.sector) ||
      a.entry.data.ticker.localeCompare(b.entry.data.ticker),
  );
}
