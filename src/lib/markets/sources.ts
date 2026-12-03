// One small adapter per data provider. Each returns plain data or
// throws; the snapshot builder decides what to do with failures.
// API keys are passed in from the Worker environment, never imported.

export interface Obs { date: string; value: number } // date = YYYY-MM-DD

type FetchFn = typeof fetch;

async function getJson(fetchFn: FetchFn, url: string, label: string): Promise<any> {
  const res = await fetchFn(url, { headers: { Accept: 'application/json', 'User-Agent': 'ercm-site-markets' } });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return res.json();
}

// ── FRED ─────────────────────────────────────────────────────
/** Newest-first observations. FRED marks missing values as ".". */
export async function fredObservations(fetchFn: FetchFn, apiKey: string, id: string, limit: number): Promise<Obs[]> {
  const u = new URL('https://api.stlouisfed.org/fred/series/observations');
  u.search = new URLSearchParams({ series_id: id, api_key: apiKey, file_type: 'json', sort_order: 'desc', limit: String(limit) }).toString();
  const data = await getJson(fetchFn, u.href, `FRED ${id}`);
  if (!Array.isArray(data?.observations)) throw new Error(`FRED ${id}: unexpected response`);
  return data.observations
    .filter((o: any) => o.value !== '.' && o.value !== '' && Number.isFinite(Number(o.value)))
    .map((o: any) => ({ date: String(o.date), value: Number(o.value) }));
}

/** Upcoming scheduled release dates (ascending) for a FRED release, from `from` onward. */
export async function fredReleaseDates(fetchFn: FetchFn, apiKey: string, releaseId: number, from: string): Promise<string[]> {
  const u = new URL('https://api.stlouisfed.org/fred/release/dates');
  u.search = new URLSearchParams({
    release_id: String(releaseId), api_key: apiKey, file_type: 'json',
    include_release_dates_with_no_data: 'true', realtime_start: from, sort_order: 'asc', limit: '12',
  }).toString();
  const data = await getJson(fetchFn, u.href, `FRED release ${releaseId}`);
  if (!Array.isArray(data?.release_dates)) throw new Error(`FRED release ${releaseId}: unexpected response`);
  return data.release_dates.map((r: any) => String(r.date)).filter((d: string) => d >= from);
}

// ── Bank of Canada Valet (no key) ────────────────────────────
/** Several series in one call. Returns newest-first observations per series code. */
export async function valetObservations(fetchFn: FetchFn, ids: string[], recent: number): Promise<Record<string, Obs[]>> {
  const url = `https://www.bankofcanada.ca/valet/observations/${ids.map(encodeURIComponent).join(',')}/json?recent=${recent}`;
  const data = await getJson(fetchFn, url, 'Bank of Canada');
  if (!Array.isArray(data?.observations)) throw new Error('Bank of Canada: unexpected response');
  const out: Record<string, Obs[]> = Object.fromEntries(ids.map((id) => [id, []]));
  for (const row of data.observations) {
    for (const id of ids) {
      const v = row?.[id]?.v;
      if (v !== undefined && v !== '' && Number.isFinite(Number(v))) out[id].push({ date: String(row.d), value: Number(v) });
    }
  }
  for (const id of ids) out[id].sort((a, b) => (a.date < b.date ? 1 : -1));
  return out;
}

// ── Finnhub earnings calendar ────────────────────────────────
export interface Earnings { date: string; hour?: string; quarter?: number; year?: number }

/** Next earnings date for one US-listed symbol within [from, to], or null. */
export async function finnhubNextEarnings(fetchFn: FetchFn, apiKey: string, symbol: string, from: string, to: string): Promise<Earnings | null> {
  const u = new URL('https://finnhub.io/api/v1/calendar/earnings');
  u.search = new URLSearchParams({ symbol, from, to, token: apiKey }).toString();
  const data = await getJson(fetchFn, u.href, `Finnhub ${symbol}`);
  if (!data || !Array.isArray(data.earningsCalendar)) throw new Error(`Finnhub ${symbol}: unexpected response`);
  const next = data.earningsCalendar
    .filter((e: any) => typeof e?.date === 'string' && e.date >= from)
    .sort((a: any, b: any) => (a.date < b.date ? -1 : 1))[0];
  return next ? { date: next.date, hour: next.hour || undefined, quarter: next.quarter, year: next.year } : null;
}
