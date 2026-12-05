// Date helpers. Market dates are calendar dates (YYYY-MM-DD strings).
// "Today" means today in Edmonton, the club's home time zone.

export const CLUB_TZ = 'America/Edmonton';

/** Today's date in Edmonton as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLUB_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function addDaysIso(iso: string, days: number): string {
  const d = toUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b).valueOf() - toUtc(a).valueOf()) / 86_400_000);
}

export function fmtDay(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  return toUtc(iso).toLocaleDateString('en-CA', { ...opts, timeZone: 'UTC' });
}

export function fmtMonth(iso: string): string {
  return toUtc(iso).toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "today", "tomorrow", "in 5 days". */
export function relativeDays(fromIso: string, toIso: string): string {
  const n = daysBetween(fromIso, toIso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n < 0) return `${-n} days ago`;
  return `in ${n} days`;
}

/** "3 hours ago", "12 minutes ago". */
export function ago(fromIsoTs: string, now = new Date()): string {
  const mins = Math.max(0, Math.round((now.valueOf() - new Date(fromIsoTs).valueOf()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
}

/**
 * A timestamp in Edmonton time, e.g. "Dec 2, 7:17 p.m. Edmonton time".
 * No zone abbreviation: Alberta moved to permanent UTC-6 ("Alberta
 * Time", ABT) in Nov 2026, and libraries disagree on what to call it
 * (some still print "MDT"). The offset itself comes from the tz database.
 */
export function fmtStamp(isoTs: string): string {
  const t = new Date(isoTs).toLocaleString('en-CA', { timeZone: CLUB_TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `${t} Edmonton time`;
}
