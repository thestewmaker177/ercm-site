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
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export function setPrivate(ctx: AstroGlobal) {
  for (const [k, v] of Object.entries(PRIVATE_HEADERS)) ctx.response.headers.set(k, v);
}
