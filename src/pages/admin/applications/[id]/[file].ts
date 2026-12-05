// GET /admin/applications/[id]/resume and /cover-letter: the applicant's
// PDFs, reviewers only.
import type { APIRoute } from 'astro';
import { reviewer, PRIVATE_HEADERS } from '../../../../lib/server/review';
import { getFile } from '../../../../lib/applications/store';
import type { FileKind } from '../../../../lib/applications/validate';

export const prerender = false;

const KINDS: Record<string, FileKind> = { resume: 'resume', 'cover-letter': 'coverLetter' };

export const GET: APIRoute = async (ctx) => {
  const r = await reviewer(ctx);
  if (!r) return ctx.redirect('/oauth/admin', 302);
  const kind = KINDS[ctx.params.file ?? ''];
  if (!kind) return new Response('Not found', { status: 404, headers: PRIVATE_HEADERS });
  const f = await getFile(r.db, ctx.params.id!, kind);
  if (!f) return new Response('Not found', { status: 404, headers: PRIVATE_HEADERS });
  return new Response(f.content, {
    headers: {
      ...PRIVATE_HEADERS,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${f.name.replace(/"/g, '')}"`,
    },
  });
};
