// GET /admin/applications/[id]/resume: the applicant's PDF, reviewers only.
import type { APIRoute } from 'astro';
import { reviewer, PRIVATE_HEADERS } from '../../../../lib/server/review';
import { getApplication, getResume } from '../../../../lib/applications/store';

export const prerender = false;

export const GET: APIRoute = async (ctx) => {
  const r = await reviewer(ctx);
  if (!r) return ctx.redirect('/oauth/admin', 302);
  const id = ctx.params.id!;
  const [a, pdf] = await Promise.all([getApplication(r.db, id), getResume(r.db, id)]);
  if (!a || !pdf) return new Response('Not found', { status: 404, headers: PRIVATE_HEADERS });
  const name = (a.resume_name ?? 'resume.pdf').replace(/"/g, '');
  return new Response(pdf, {
    headers: {
      ...PRIVATE_HEADERS,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}"`,
    },
  });
};
