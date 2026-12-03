// GET /admin/applications/export.csv?cohort=...: all applications in a
// cohort as CSV (no resumes), for scoring in a spreadsheet. Reviewers only.
import type { APIRoute } from 'astro';
import { reviewer, PRIVATE_HEADERS } from '../../../lib/server/review';
import { listApplications } from '../../../lib/applications/store';

export const prerender = false;

const COLS = ['id', 'full_name', 'email', 'faculty', 'year', 'why', 'pitch', 'experience', 'linkedin', 'resume_name', 'submitted_at', 'updated_at'] as const;

// Quote every cell; neutralise spreadsheet formulas (cells starting =, +, -, @).
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export const GET: APIRoute = async (ctx) => {
  const r = await reviewer(ctx);
  if (!r) return ctx.redirect('/oauth/admin', 302);
  const cohort = ctx.url.searchParams.get('cohort') ?? '';
  const rows = await listApplications(r.db, cohort);
  const csv = [COLS.join(','), ...rows.map((a) => COLS.map((c) => cell(a[c])).join(','))].join('\r\n');
  const file = `ercm-applications-${cohort.replace(/[^\w-]+/g, '-').toLowerCase() || 'all'}.csv`;
  return new Response('﻿' + csv, {
    headers: { ...PRIVATE_HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}"` },
  });
};
