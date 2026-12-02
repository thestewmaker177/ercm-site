// GET /oauth: step 1 of CMS login. Decap opens this in a popup; we
// send the browser to GitHub's authorise screen with a one-time
// `state` value stored in a short-lived cookie (blocks forged logins).
import type { APIRoute } from 'astro';
import { ALLOWED_SCOPES, STATE_COOKIE, secrets } from '../../lib/server/oauth';

export const prerender = false;

export const GET: APIRoute = ({ url }) => {
  const { clientId } = secrets();
  if (!clientId) {
    return new Response('CMS login is not configured: GITHUB_CLIENT_ID is missing in Cloudflare.', {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const requested = url.searchParams.get('scope') ?? 'public_repo';
  const scope = ALLOWED_SCOPES.has(requested) ? requested : 'public_repo';
  const state = crypto.randomUUID();

  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', clientId);
  authorize.searchParams.set('redirect_uri', new URL('/oauth/callback', url.origin).href);
  authorize.searchParams.set('scope', scope);
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('allow_signup', 'false');

  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.href,
      'Cache-Control': 'no-store',
      'Set-Cookie': `${STATE_COOKIE}=${state}; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
};
