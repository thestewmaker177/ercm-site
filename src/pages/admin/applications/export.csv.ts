// GET /admin/applications/export.csv?cohort=...: all applications in a
// cohort as CSV (no files), for scoring in a spreadsheet. Reviewers only.
import type { APIRoute } from 'astro';
import { reviewer, PRIVATE_HEADERS, signIn } from '../../../lib/server/review';
import { listApplications, answersOf, type ApplicationRow } from '../../../lib/applications/store';
import type { Answers } from '../../../lib/applications/validate';

export const prerender = false;

const COLS: [string, (a: ApplicationRow, x: Answers) => unknown][] = [
  ['id', (a) => a.id],
  ['full_name', (a) => a.full_name],
  ['email', (a) => a.email],
  ['role', (_, x) => x.role],
  ['faculty', (_, x) => x.faculty],
  ['major', (_, x) => x.major],
  ['minor', (_, x) => x.minor],
  ['current_year', (_, x) => x.year],
  ['expected_graduation', (_, x) => x.graduation],
  ['uacms_position', (_, x) => x.position],
  ['sector_choice_1', (_, x) => x.sectorRanking[0]],
  ['sector_choice_2', (_, x) => x.sectorRanking[1]],
  ['sector_choice_3', (_, x) => x.sectorRanking[2]],
  ['sector_choice_4', (_, x) => x.sectorRanking[3]],
  ['sector_choice_5', (_, x) => x.sectorRanking[4]],
  ['sector_choice_6', (_, x) => x.sectorRanking[5]],
  ['sector_choice_7', (_, x) => x.sectorRanking[6]],
  ['modelling_research_experience_1_5', (_, x) => x.modellingExperience],
  ['capital_markets_experience_1_5', (_, x) => x.marketsExperience],
  ['hours_per_week', (_, x) => x.hours],
  ['relevant_coursework', (_, x) => x.coursework],
  ['company_or_sector_pitch', (_, x) => x.pitch],
  ['project_link', (_, x) => x.projectLink],
  ['why_uacms', (_, x) => x.why],
  ['market_outlook_12m', (_, x) => x.outlook],
  ['backtesting', (_, x) => x.backtest],
  ['anything_else', (_, x) => x.extra],
  ['files', (a) => a.file_kinds],
  ['confirmation_email', (a) => a.confirmation],
  ['submitted_at', (a) => a.submitted_at],
  ['updated_at', (a) => a.updated_at],
];

// Quote every cell; neutralise spreadsheet formulas (cells starting =, +, -, @).
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export const GET: APIRoute = async (ctx) => {
  const r = await reviewer(ctx);
  if (!r) return signIn(ctx.request);
  const cohort = ctx.url.searchParams.get('cohort') ?? '';
  const rows = await listApplications(r.db, cohort);
  const csv = [
    COLS.map(([h]) => h).join(','),
    ...rows.map((a) => { const x = answersOf(a); return COLS.map(([, f]) => cell(f(a, x))).join(','); }),
  ].join('\r\n');
  const file = `uacms-applications-${cohort.replace(/[^\w-]+/g, '-').toLowerCase() || 'all'}.csv`;
  return new Response('﻿' + csv, {
    headers: { ...PRIVATE_HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}"` },
  });
};
