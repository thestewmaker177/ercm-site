// GET /oauth/callback: step 2 of CMS login. GitHub returns here with a
// one-time code. We check the state cookie, swap the code for an access
// token server-side (using the secret), and pass the token to the editor.
// Whether that GitHub account may actually edit is decided by GitHub:
// Decap refuses anyone without write access to the repo.
import type { APIRoute } from 'astro';
import { STATE_COOKIE, handshakePage, readCookie, secrets } from '../../../lib/server/oauth';

export const prerender = false;

export const GET: APIRoute = async ({ url, request }) => {
  const origin = url.origin;
  const fail = (message: string) => handshakePage(origin, 'error', { message });

  const { clientId, clientSecret } = secrets();
  if (!clientId || !clientSecret) return fail('CMS login is not configured on the server.');

  const ghError = url.searchParams.get('error');
  if (ghError) return fail(url.searchParams.get('error_description') ?? ghError);

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = readCookie(request.headers.get('cookie'), STATE_COOKIE);
  if (!code || !state || !expected || state !== expected) {
    return fail('Login session expired or did not match. Please try again.');
  }

  let token: string | undefined;
  try {
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'ercm-site-cms' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: new URL('/oauth/callback', origin).href,
      }),
    });
    const data = (await res.json()) as { access_token?: string; error_description?: string };
    if (!data.access_token) return fail(data.error_description ?? 'GitHub did not return a token.');
    token = data.access_token;
  } catch {
    return fail('Could not reach GitHub. Please try again.');
  }

  return handshakePage(origin, 'success', { token, provider: 'github' });
};
