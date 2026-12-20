// GET /oauth/admin: reviewer sign-in, step 1. Sends the browser to
// GitHub asking only for the public profile (no repository access).
import type { APIRoute } from 'astro';
import { NEXT_COOKIE, STATE_COOKIE, secrets } from '../../lib/server/oauth';

export const prerender = false;

export const GET: APIRoute = ({ url }) => {
  const { clientId } = secrets();
  if (!clientId) return new Response('Sign-in is not configured.', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  const state = crypto.randomUUID();
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', clientId);
  // A sub-path of the registered callback, which GitHub accepts.
  authorize.searchParams.set('redirect_uri', new URL('/oauth/callback/admin', url.origin).href);
  authorize.searchParams.set('scope', 'read:user');
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('allow_signup', 'false');
  const headers = new Headers({ Location: authorize.href, 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', `${STATE_COOKIE}=${state}; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  headers.append('Set-Cookie', `${NEXT_COOKIE}=${url.searchParams.get('next') === 'cms' ? 'cms' : ''}; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=${url.searchParams.get('next') === 'cms' ? 600 : 0}`);
  return new Response(null, { status: 302, headers });
};
