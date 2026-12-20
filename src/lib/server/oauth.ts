// Shared helpers for the GitHub OAuth bridge used by Decap CMS.
// The client secret only ever exists in Cloudflare (as an encrypted
// secret) and in this server code; it never reaches the browser.

import { env } from 'cloudflare:workers';

export const STATE_COOKIE = 'ercm_oauth_state';
/** Reviewer sign-in started from the editor's Applications view (?next=cms) returns there. */
export const NEXT_COOKIE = 'ercm_review_next';
export const ALLOWED_SCOPES = new Set(['public_repo', 'repo']);

export function secrets() {
  const e = env as unknown as Record<string, string | undefined>;
  return { clientId: e.GITHUB_CLIENT_ID, clientSecret: e.GITHUB_CLIENT_SECRET };
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/**
 * The page GitHub redirects back to. It runs Decap's postMessage
 * handshake with the editor window that opened the login popup, and
 * only ever talks to our own origin.
 */
export function handshakePage(
  origin: string,
  status: 'success' | 'error',
  content: Record<string, string>,
): Response {
  const message = `authorization:github:${status}:${JSON.stringify(content)}`;
  // Escape "<" so nothing in the payload can close the script tag.
  const js = (v: string) => JSON.stringify(v).replace(/</g, '\\u003c');
  const heading = status === 'success' ? 'Signed in.' : 'Sign-in failed.';
  const detail = status === 'success'
    ? 'You can close this window if it does not close itself.'
    : 'Close this window and try again from the editor.';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<title>${heading}</title></head>
<body style="font-family:system-ui,sans-serif;padding:2rem;color:#14233F;background:#FDFDFC">
<p><strong>${heading}</strong> ${detail}</p>
<script>
(function () {
  var origin = ${js(origin)};
  var message = ${js(message)};
  if (!window.opener) return;
  function receive(e) {
    if (e.origin !== origin) return;
    window.opener.postMessage(message, origin);
    window.removeEventListener('message', receive);
  }
  window.addEventListener('message', receive, false);
  window.opener.postMessage('authorizing:github', origin);
})();
</script></body></html>`;

  return new Response(html, {
    status: status === 'success' ? 200 : 400,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Set-Cookie': `${STATE_COOKIE}=; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    },
  });
}
