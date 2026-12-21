// ─────────────────────────────────────────────────────────────
// SINGLE-FILE SETTINGS edited in the CMS:
//   src/data/program.yml   Analyst Program: dates, structure, curriculum...
//   src/data/site.yml      contact details, socials, About text
// Parsed and validated here at build time (and bundled for the server).
// A bad edit fails the build; the live site keeps the last good version.
// ─────────────────────────────────────────────────────────────

import { z } from 'astro/zod';
import { parse } from 'yaml';
import programRaw from '../data/program.yml?raw';
import { ANALYST_ROLE, RENAMED_ROLES } from './applications/validate';
import siteRaw from '../data/site.yml?raw';

const text = z.string().optional().transform((v) => v?.trim() || undefined);
const url = z.union([z.literal(''), z.url()]).optional().transform((v) => v || undefined);

export const programSchema = z.object({
  cohort: z.string().min(1),
  placeholder: z.boolean().default(false),
  opens: z.coerce.date(),
  closes: z.coerce.date(),
  decisionsBy: z.coerce.date(),
  programStart: z.coerce.date(),
  programEnd: z.coerce.date(),
  hoursPerWeek: z.string().min(1),
  intro: z.string().min(1),
  recruitingNote: text,
  // Program structure. The seven sectors themselves are fixed in
  // src/lib/taxonomy.ts (coverage and the form use the same list).
  programSize: z.string().min(1),        // e.g. "8 to 10 analysts"
  analystsPerSector: z.string().min(1),  // e.g. "1 or 2 analysts"
  structureIntro: z.string().min(1),
  curriculum: z.array(z.object({ when: z.string().min(1), title: z.string().min(1), description: z.string().min(1) })).default([]),
  criteria: z.array(z.string().min(1)).default([]),
  faq: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).default([]),
  // Roles recruited alongside the Analyst Program, through the same form.
  // Applicants choose one in the "Role" dropdown; each is listed under
  // "Other openings" on the program page.
  otherRoles: z.array(z.object({
    title: z.string().min(1),
    openings: z.number().int().min(1).default(1),
    description: z.string().min(1),
    lookingFor: text,
  })).default([]),
  allowedEmailDomains: z.array(z.string().min(3)).default(['ualberta.ca']),
  retentionDays: z.number().int().min(30).max(730).default(180),
}).refine((p) => p.opens < p.closes, { message: 'Applications must open before they close.', path: ['closes'] });

// A TradingView symbol: EXCHANGE:SYMBOL, e.g. TSX:CNQ, NASDAQ:NVDA, NYSE:BRK.B
export const TV_SYMBOL_RE = /^[A-Z_]+:[A-Z0-9._!]+$/;

export const siteSettingsSchema = z.object({
  // "Under construction" switch. While true, every public page shows the
  // closed notice instead of its content (after the next publish). The
  // CMS (/admin) and reviewer pages keep working so it can be turned off.
  maintenance: z.boolean().default(false),
  showResearch: z.boolean().default(false),
  showPlacements: z.boolean().default(false),
  maintenanceMessage: text,
  // People to contact, in display order (Contact page, Sponsor panel,
  // privacy page). The first one is the reply-to on applicant emails.
  contacts: z.array(z.object({
    name: z.string().min(1),
    role: text,
    email: z.email(),
  })).default([]),
  instagram: url,
  linkedin: url,
  aboutHeadline: z.string().min(1),
  aboutBody: z.string().min(1),
  aboutPlaceholder: z.boolean().default(false),
  // Home page ticker tape, in display order. Edited in the CMS.
  tickerTape: z.array(z.object({
    symbol: z.string().regex(TV_SYMBOL_RE, 'Use EXCHANGE:SYMBOL, e.g. TSX:CNQ'),
    title: z.string().max(24).optional(),
  })).max(150).default([]),
});

export const PROGRAM = programSchema.parse(parse(programRaw));

// ── Roles on the application form ──
// Equity Research Analyst is always the first option; the other roles come
// from Site settings > Analyst Program > Other openings.
export { ANALYST_ROLE };
export const roleSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The role a ?role= link points to; links with the old names still work. */
export function roleFromSlug(slug: string | null, roles: string[]): string | undefined {
  const renamed = Object.entries(RENAMED_ROLES).find(([from]) => roleSlug(from) === slug)?.[1];
  return roles.find((t) => t === renamed || roleSlug(t) === slug);
}
export function roleOptions(p = PROGRAM): string[] {
  return [ANALYST_ROLE, ...p.otherRoles.map((r) => r.title).filter((t) => t !== ANALYST_ROLE)];
}
export const SITE_SETTINGS = siteSettingsSchema.parse(parse(siteRaw));

/**
 * The on/off switches in Site settings. Pages read these at build time, so a
 * change goes live with the rebuild that every CMS publish triggers.
 *   research    off: no report pages are built, and every place research
 *               appears says the reports are coming soon.
 *   placements  off: "Where our analysts go" (home, /about/outcomes and its
 *               nav link) is not built at all.
 */
export const FEATURES = {
  research: SITE_SETTINGS.showResearch,
  placements: SITE_SETTINGS.showPlacements,
} as const;

// ── Program phase: drives the Join button, program page and the form ──
export type ProgramPhase = 'tba' | 'upcoming' | 'open' | 'review' | 'decided';

export function programPhase(p = PROGRAM, now = new Date()): ProgramPhase {
  if (p.placeholder) return 'tba';
  if (now < p.opens) return 'upcoming';
  if (now <= p.closes) return 'open';
  // decisionsBy is a calendar date; treat it as the end of that day in Edmonton (UTC-6).
  const decided = new Date(p.decisionsBy.valueOf() + 30 * 3_600_000);
  return now < decided ? 'review' : 'decided';
}

/** When applications from this cohort are deleted. */
export function purgeAfter(p = PROGRAM): string {
  const d = new Date(p.decisionsBy);
  d.setUTCDate(d.getUTCDate() + p.retentionDays);
  return d.toISOString().slice(0, 10);
}

export function isAllowedEmail(addr: string, p = PROGRAM): boolean {
  const domain = addr.trim().toLowerCase().split('@')[1] ?? '';
  return p.allowedEmailDomains.some((d) => domain === d.toLowerCase());
}

/** Format a date/time in Edmonton time. */
export function fmtWhen(d: Date, withTime = true): string {
  const date = d.toLocaleDateString('en-CA', { timeZone: 'America/Edmonton', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  if (!withTime) return date;
  const time = d.toLocaleTimeString('en-CA', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time} Edmonton time`;
}
/** Calendar dates stored as UTC midnight: format without shifting the day. */
export const fmtDateOnly = (d: Date) =>
  d.toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
