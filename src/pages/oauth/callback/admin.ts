// GET /oauth/callback/admin: reviewer sign-in, step 2. Checks state,
// swaps the code for a token, asks GitHub who this is, checks the
// reviewer allowlist, then sets a signed session cookie. The GitHub
// token is used once here and never stored.
import type { APIRoute } from 'astro';
import { NEXT_COOKIE, STATE_COOKIE, readCookie, secrets } from '../../../lib/server/oauth';
import { createSession, isReviewer, sessionCookie } from '../../../lib/server/session';

export const prerender = false;

const page = (status: number, title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width"><title>${title}</title></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;color:#14233F;background:#FDFDFC">
<h1 style="font-weight:500">${title}</h1><p>${body}</p><p><a href="/" style="color:#8D6C28">Back to the site</a></p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': `${STATE_COOKIE}=; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0` } },
  );

export const GET: APIRoute = async ({ url, request }) => {
  const { clientId, clientSecret } = secrets();
  if (!clientId || !clientSecret) return page(500, 'Sign-in is not configured', 'The server is missing its GitHub settings.');

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = readCookie(request.headers.get('cookie'), STATE_COOKIE);
  if (!code || !state || !expected || state !== expected) return page(400, 'Sign-in expired', 'Please <a href="/oauth/admin">try again</a>.');

  let login: string | undefined;
  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'ercm-site-review' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: new URL('/oauth/callback/admin', url.origin).href }),
    });
    const tok = (await tokenRes.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    const { access_token } = tok;
    if (!access_token) {
      // Show GitHub's own reason (never contains secrets) so the cause is visible.
      const esc = (s: string) => s.replace(/[<>&"]/g, '');
      const reason = tok.error ? `GitHub said: <code>${esc(tok.error)}</code>${tok.error_description ? `, "${esc(tok.error_description)}"` : ''}.` : `GitHub returned HTTP ${tokenRes.status} with no token.`;
      console.error('reviewer sign-in: token exchange failed', tokenRes.status, tok.error, tok.error_description);
      return page(400, 'Sign-in failed', `GitHub did not confirm the sign-in. ${reason} Please <a href="/oauth/admin">try again</a>.`);
    }
    const userRes = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'ercm-site-review' } });
    login = ((await userRes.json()) as { login?: string }).login;
  } catch {
    return page(502, 'Could not reach GitHub', 'Please <a href="/oauth/admin">try again</a> in a moment.');
  }

  if (!login || !isReviewer(login)) {
    return page(403, 'Not a reviewer', `The GitHub account <strong>${(login ?? 'unknown').replace(/[<>&"]/g, '')}</strong> isn't on UACMS's list of application reviewers. Ask the site admin to add it.`);
  }

  const toCms = readCookie(request.headers.get('cookie'), NEXT_COOKIE) === 'cms';
  const headers = new Headers({ Location: toCms ? '/admin?view=applications' : '/admin/applications', 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', `${NEXT_COOKIE}=; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
  headers.append('Set-Cookie', sessionCookie(await createSession(login, clientSecret)));
  headers.append('Set-Cookie', `${STATE_COOKIE}=; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
  return new Response(null, { status: 302, headers });
};
