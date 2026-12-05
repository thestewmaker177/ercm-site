// One small adapter per data provider. Each returns plain data or
// throws; the snapshot builder decides what to do with failures.
// API keys are passed in from the Worker environment, never imported.

export interface Obs { date: string; value: number } // date = YYYY-MM-DD

type FetchFn = typeof fetch;

/**
 * Wrap fetch for one refresh run:
 *  - each request times out after `timeoutMs`
 *  - a network error, timeout, HTTP 429 or 5xx is retried once after a
 *    short pause, drawing on a shared budget. Workers' free plan allows
 *    50 outbound requests per run and a normal run uses about 32, so
 *    retries are capped rather than unlimited.
 *  - at most `maxConcurrent` requests are in flight, so a provider never
 *    sees a burst of 18 simultaneous calls from us.
 */
export function resilientFetch(base: FetchFn, opts: { retryBudget?: number; timeoutMs?: number; pauseMs?: number; maxConcurrent?: number } = {}): FetchFn {
  let budget = opts.retryBudget ?? 12;
  const timeoutMs = opts.timeoutMs ?? 8000;
  const pauseMs = opts.pauseMs ?? 1500;
  const max = opts.maxConcurrent ?? 4;
  let active = 0;
  const queue: (() => void)[] = [];
  const slot = async () => { if (active >= max) await new Promise<void>((r) => queue.push(r)); active++; };
  const release = () => { active--; queue.shift()?.(); };

  const once = async (input: RequestInfo | URL, init?: RequestInit) => {
    await slot();
    try { return await base(input, { ...init, signal: AbortSignal.timeout(timeoutMs) }); }
    finally { release(); }
  };
  const transient = (r: Response) => r.status === 429 || r.status >= 500;

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const res = await once(input, init);
      if (!transient(res) || budget <= 0) return res;
    } catch (e) {
      if (budget <= 0) throw e;
    }
    budget--;
    await new Promise((r) => setTimeout(r, pauseMs));
    return once(input, init);
  }) as FetchFn;
}

async function getJson(fetchFn: FetchFn, url: string, label: string): Promise<any> {
  let res: Response;
  try {
    res = await fetchFn(url, { headers: { Accept: 'application/json', 'User-Agent': 'ercm-site-markets' } });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new Error(`${label}: ${timedOut ? 'timed out' : 'could not connect'}`);
  }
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

/** Scheduled release dates (ascending) for a FRED release, from `from` onward (pass a past date to include recent releases). */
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
export interface Earnings { date: string; hour?: string; quarter?: number; year?: number; epsActual?: number; epsEstimate?: number }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const toEarnings = (e: any): Earnings => ({
  date: e.date, hour: e.hour || undefined, quarter: e.quarter, year: e.year,
  epsActual: num(e.epsActual), epsEstimate: num(e.epsEstimate),
});

/**
 * Earnings for one US-listed symbol in a single call: the next date on or
 * after `today` (up to `to`), and the most recent date in [from, today).
 */
export async function finnhubEarnings(
  fetchFn: FetchFn, apiKey: string, symbol: string, from: string, today: string, to: string,
): Promise<{ next: Earnings | null; last: Earnings | null }> {
  const u = new URL('https://finnhub.io/api/v1/calendar/earnings');
  u.search = new URLSearchParams({ symbol, from, to, token: apiKey }).toString();
  const data = await getJson(fetchFn, u.href, `Finnhub ${symbol}`);
  if (!data || !Array.isArray(data.earningsCalendar)) throw new Error(`Finnhub ${symbol}: unexpected response`);
  const rows = data.earningsCalendar
    .filter((e: any) => typeof e?.date === 'string')
    .sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
  const next = rows.find((e: any) => e.date >= today);
  const last = rows.filter((e: any) => e.date >= from && e.date < today).at(-1);
  return { next: next ? toEarnings(next) : null, last: last ? toEarnings(last) : null };
}
