// POST /admin/applications/logout: end the reviewer session.
import type { APIRoute } from 'astro';
import { clearSessionCookie } from '../../../lib/server/session';

export const prerender = false;

export const POST: APIRoute = () =>
  new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': clearSessionCookie, 'Cache-Control': 'no-store' } });
