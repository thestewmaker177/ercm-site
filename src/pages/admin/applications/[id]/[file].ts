// GET /admin/applications/[id]/resume, /cover-letter and /project1-3: the
// applicant's files, reviewers only. Always a download, never opened here.
import type { APIRoute } from 'astro';
import { reviewer, PRIVATE_HEADERS, signIn } from '../../../../lib/server/review';
import { getFile } from '../../../../lib/applications/store';
import type { FileKind } from '../../../../lib/applications/validate';

export const prerender = false;

const KINDS: Record<string, FileKind> = { resume: 'resume', 'cover-letter': 'coverLetter', project1: 'project1', project2: 'project2', project3: 'project3' };

export const GET: APIRoute = async (ctx) => {
  const r = await reviewer(ctx);
  if (!r) return signIn(ctx.request);
  const kind = KINDS[ctx.params.file ?? ''];
  if (!kind) return new Response('Not found', { status: 404, headers: PRIVATE_HEADERS });
  const f = await getFile(r.db, ctx.params.id!, kind);
  if (!f) return new Response('Not found', { status: 404, headers: PRIVATE_HEADERS });
  return new Response(f.content, {
    headers: {
      ...PRIVATE_HEADERS,
      'Content-Type': kind.startsWith('project') ? 'application/octet-stream' : 'application/pdf',
      'Content-Disposition': `attachment; filename="${f.name.replace(/"/g, '')}"`,
    },
  });
};
