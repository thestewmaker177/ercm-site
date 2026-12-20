// Guard used by every /admin/applications page and endpoint.
import type { AstroGlobal, APIContext } from 'astro';
import { env } from 'cloudflare:workers';
import { readCookie } from './oauth';
import { readSession, SESSION_COOKIE } from './session';

export interface Reviewer { login: string; cookie: string; secret: string; db: D1Database }

export async function reviewer(ctx: AstroGlobal | APIContext): Promise<Reviewer | null> {
  const e = env as unknown as Env & { GITHUB_CLIENT_SECRET?: string };
  const cookie = readCookie(ctx.request.headers.get('cookie'), SESSION_COOKIE);
  const login = await readSession(cookie, e.GITHUB_CLIENT_SECRET);
  if (!login || !cookie || !e.GITHUB_CLIENT_SECRET || !e.APPLICATIONS) return null;
  return { login, cookie, secret: e.GITHUB_CLIENT_SECRET, db: e.APPLICATIONS };
}

/** Headers every private response carries. */
export const PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  // Framable only by our own pages: the Decap editor at /admin shows
  // this list inside its sidebar view. Other sites still cannot frame it.
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export function setPrivate(ctx: AstroGlobal) {
  for (const [k, v] of Object.entries(PRIVATE_HEADERS)) ctx.response.headers.set(k, v);
}

/** True when the browser is loading this page inside an iframe (the /admin editor). */
export function isFramed(request: Request): boolean {
  return request.headers.get('sec-fetch-dest') === 'iframe';
}

/**
 * Where a signed-out reviewer goes. On its own page: straight to GitHub.
 * Inside the editor's frame GitHub refuses to load, so show a button that
 * signs in from the whole window and comes back to the editor.
 */
export function signIn(request: Request): Response {
  if (!isFramed(request)) {
    return new Response(null, { status: 302, headers: { Location: '/oauth/admin', 'Cache-Control': 'no-store' } });
  }
  const html = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Sign in</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;color:#1E3A31;background:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="text-align:center;max-width:26rem;padding:2rem">
<p style="font-size:1.15rem;margin:0 0 .5rem">Sign in to view applications</p>
<p style="color:#5b6660;font-size:.9rem;margin:0 0 1.5rem">Applications use a separate reviewer sign-in. You will come straight back here.</p>
<a href="/oauth/admin?next=cms" target="_top" style="display:inline-block;background:#1E3A31;color:#fff;text-decoration:none;padding:.6rem 1.2rem;border-radius:4px;font-size:.95rem">Sign in with GitHub</a>
</div></body></html>`;
  return new Response(html, { status: 401, headers: { ...PRIVATE_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
}
