// POST /admin/applications/logout: end the reviewer session.
// Inside the editor's frame, stay in the frame (it then offers sign-in);
// on its own page, go to the home page.
import type { APIRoute } from 'astro';
import { clearSessionCookie } from '../../../lib/server/session';
import { isFramed } from '../../../lib/server/review';

export const prerender = false;

export const POST: APIRoute = ({ request }) =>
  new Response(null, {
    status: 303,
    headers: { Location: isFramed(request) ? '/admin/applications' : '/', 'Set-Cookie': clearSessionCookie, 'Cache-Control': 'no-store' },
  });
