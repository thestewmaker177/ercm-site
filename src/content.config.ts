// ─────────────────────────────────────────────────────────────
// CONTENT MODEL. Six collections, each a folder of files under
// src/content/. The CMS writes these files; the site reads them.
// If a file breaks its schema, the build fails and the live site
// stays on the previous good version (nothing broken ever ships).
//
// Every collection has:
//   placeholder  true = example content, rendered with a visible
//                "Placeholder" banner. Never set on real work.
//   draft        true = saved but not shown on the site (where relevant).
// ─────────────────────────────────────────────────────────────

import { defineCollection, reference } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { parse as parseYaml } from 'yaml';
import { z } from 'astro/zod';
import {
  CALLS, CURRENCIES, EVENT_TYPES, EXCHANGES,
  INDICATOR_STATUS, INDICATOR_ACCESS, MEMBER_STATUS, ROBUSTNESS_VERDICTS, SECTORS,
} from './lib/taxonomy';

// The CMS saves a cleared optional field as "", so treat "" as absent.
const optionalText = z.string().optional().transform((v) => v?.trim() || undefined);
const optionalUrl = z.union([z.literal(''), z.url()]).optional().transform((v) => v || undefined);
const optionalDate = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.date().optional());
const optionalNumber = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.number().positive().optional());
const ticker = z.string().regex(/^[A-Z0-9.-]{1,10}$/, 'Uppercase ticker, e.g. CNQ or ATH');
const flags = {
  placeholder: z.boolean().default(false),
};

// ── Report ── /research/[yyyy-mm-ticker] ─────────────────────
export const reportSchema = z.object({
  title: z.string().min(5),
  company: z.string().min(1),
  ticker,
  exchange: z.enum(EXCHANGES),
  sector: z.enum(SECTORS),
  call: z.enum(CALLS),
  currency: z.enum(CURRENCIES),
  priceAtPublication: z.number().positive(),
  target: z.number().positive(),
  horizonMonths: z.number().int().min(1).max(60),
  date: z.coerce.date(), // publication date; also sets the URL's yyyy-mm
  authors: z.array(reference('team')).min(1),
  thesisLine: z.string().min(10).max(300), // one sentence for the tear sheet
  // Body sections, in reading order. Each is markdown.
  thesis: z.string().min(1),
  business: z.string().min(1),
  drivers: z.string().min(1),
  valuation: z.string().min(1),
  risks: z.string().min(1),
  wrongIf: z.string().min(1), // "What would prove this wrong"
  authorHoldsPosition: z.boolean().default(false),
  clubHoldsPosition: z.boolean().default(false),
  pdf: optionalText,
  // Closing the call (track record). Filled in once, when the call is
  // closed: at the horizon end or when the target is reached.
  closedOn: optionalDate,
  closePrice: optionalNumber,
  closeNote: optionalText,
  draft: z.boolean().default(false),
  ...flags,
});

// ── Team member ── /about/team, /about/outcomes ──────────────
// Members titled "President" head the program structure; members with a
// sector appear under that sector; everyone else is listed as before.
export const teamSchema = z.object({
  name: z.string().min(1),
  ercmRole: z.string().min(1), // e.g. "President" or "Analyst"
  // Analysts only: the one sector they cover. Presidents leave it blank.
  sector: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.enum(SECTORS).optional()),
  status: z.enum(MEMBER_STATUS),
  term: z.string().min(1), // e.g. "2026-27"
  faculty: optionalText,
  currentRole: optionalText, // alumni: role held now, for /about/outcomes
  linkedin: optionalUrl,
  photo: optionalText,
  order: z.number().int().default(100), // lower sorts first
  ...flags,
});

// ── Coverage entry ── /research#coverage ─────────────────────
// Call, target, latest report AND status (Initiating / Active) are NOT
// stored here: they are derived from published reports on the same
// ticker, so nobody has to remember to update them. The only manual
// status is `dropped`.
export const coverageSchema = z.object({
  ticker,
  company: z.string().min(1),
  exchange: z.enum(EXCHANGES),
  sector: z.enum(SECTORS),
  // US exchange symbol when a Canadian name is cross-listed (CNR -> CNI).
  // Phase 3 uses it to pull earnings dates from the US data feed.
  usSymbol: z.union([z.literal(''), ticker]).optional().transform((v) => v || undefined),
  analysts: z.array(reference('team')).default([]),
  added: z.coerce.date(),
  // Manual next-earnings date. Needed for names with no US listing
  // (Finnhub can't see them); overrides Finnhub if both exist. A past
  // date is simply ignored, so nothing goes stale.
  nextEarnings: optionalDate,
  // The company's quarterly results page (investor relations). Linked from
  // the calendar's "Past 30 days" list once results are out.
  resultsUrl: optionalUrl,
  dropped: z.boolean().default(false),
  ...flags,
});

// ── Indicator ── /quant/[slug] ───────────────────────────────
export const indicatorSchema = z.object({
  name: z.string().min(1),
  summary: z.string().min(10).max(200),
  status: z.enum(INDICATOR_STATUS),
  measures: z.string().min(1),
  intuition: z.string().min(1),
  logic: z.string().min(1), // plain English before any code
  parameters: z
    .array(z.object({ name: z.string(), default: z.string(), description: z.string() }))
    .default([]),
  version: optionalText,                // e.g. "v1.2"; robustness results refer to this version
  access: z.enum(INDICATOR_ACCESS).default('Open source'),
  tradingviewUrl: optionalUrl,
  scriptUrl: optionalUrl,
  // TradingView widgets can't load community scripts, so the page shows
  // an uploaded chart image plus a link to the live script.
  chartImage: optionalText,
  chartCaption: optionalText,           // what the chart shows, incl. symbol, timeframe and date
  verdict: z.enum(ROBUSTNESS_VERDICTS).default('Not yet tested'),
  testedOn: optionalDate,               // date of the robustness run reported below
  robustness: optionalText,             // results, markdown (tables welcome)
  date: optionalDate,                   // publication date
  authors: z.array(reference('team')).min(1),
  draft: z.boolean().default(false),
  ...flags,
});

// ── Standalone page ── e.g. /quant/methodology ───────────────
export const pageSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(10).max(300),
  updated: z.coerce.date(),
  ...flags,
});

// ── Weekly note ── /markets/notes/[yyyy-mm-dd] ───────────────
export const noteSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  summary: z.string().min(10).max(300),
  authors: z.array(reference('team')).min(1),
  draft: z.boolean().default(false),
  ...flags,
});

// ── Event ── /connect/events ─────────────────────────────────
export const eventSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(), // start, stored with timezone offset
  endDate: z.coerce.date().optional(),
  type: z.enum(EVENT_TYPES),
  location: z.string().min(1),
  summary: z.string().min(10).max(300),
  registrationUrl: optionalUrl,
  draft: z.boolean().default(false),
  ...flags,
});

// ── Partner ── /connect/partners ─────────────────────────────
export const PARTNER_TYPES = ['Sponsor', 'Industry partner', 'Campus partner'] as const;
export const partnerSchema = z.object({
  name: z.string().min(1),
  type: z.enum(PARTNER_TYPES),
  url: optionalUrl,
  logo: optionalText,
  description: optionalText,
  since: optionalDate,
  active: z.boolean().default(true),
  order: z.number().int().default(100),
  ...flags,
});

// ── Placement ── "Where our analysts go" ─────────────────────
// One file per analyst placement. Shown on the home page and
// /about/outcomes while Site settings > "Show 'Where our analysts go'" is on.
export const placementSchema = z.object({
  firm: z.string().min(1),
  role: z.string().min(1),
  year: z.number().int().min(2026).max(2100),
  cohort: optionalText,                 // e.g. "Winter 2027"
  logo: optionalText,                   // uploaded image path
  analystName: optionalText,
  showName: z.boolean().default(false), // the name is public only when ticked
  link: optionalUrl,                    // firm website or a news post
});

// ── Market calendar ── fixed-date events (FOMC, BoC) ─────────
// One YAML file (src/data/market-calendar.yml) edited in the CMS.
export const CALENDAR_KINDS = ['fomc', 'boc', 'other'] as const;
export const calendarEventSchema = z.object({
  date: z.coerce.date(),
  kind: z.enum(CALENDAR_KINDS),
  label: z.string().min(1),
  time: optionalText,
});

const folder = (name: string, ext = 'md') =>
  glob({ pattern: `**/*.${ext}`, base: `./src/content/${name}` });

export const collections = {
  reports: defineCollection({ loader: folder('reports'), schema: reportSchema }),
  team: defineCollection({ loader: folder('team'), schema: teamSchema }),
  coverage: defineCollection({ loader: folder('coverage', 'yml'), schema: coverageSchema }),
  indicators: defineCollection({ loader: folder('indicators'), schema: indicatorSchema }),
  notes: defineCollection({ loader: folder('notes'), schema: noteSchema }),
  events: defineCollection({ loader: folder('events'), schema: eventSchema }),
  partners: defineCollection({ loader: folder('partners', 'yml'), schema: partnerSchema }),
  placements: defineCollection({ loader: folder('placements', 'yml'), schema: placementSchema }),
  pages: defineCollection({ loader: folder('pages'), schema: pageSchema }),
  marketCalendar: defineCollection({
    loader: file('src/data/market-calendar.yml', {
      parser: (text) =>
        ((parseYaml(text)?.events ?? []) as Record<string, unknown>[]).map((e, i) => ({
          id: `${String(e.date)}-${String(e.kind)}-${i}`,
          ...e,
        })),
    }),
    schema: calendarEventSchema,
  }),
};
