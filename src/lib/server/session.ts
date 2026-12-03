// Signed session cookie for application reviewers.
// The signing key is derived from GITHUB_CLIENT_SECRET (already a
// server-only secret), so no extra secret is needed. Rotating that
// secret signs everyone out, which is the right behaviour.

import { SITE } from '../../../site.config.mjs';

export const SESSION_COOKIE = 'ercm_review';
export const SESSION_PATH = '/admin/applications';
const SESSION_HOURS = 8;

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(`ercm-review-session-v1:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Is this GitHub login on the reviewer allowlist in site.config.mjs? */
export function isReviewer(login: string): boolean {
  return (SITE.applicationReviewers as string[]).some((r) => r.toLowerCase() === login.toLowerCase());
}

export async function createSession(login: string, secret: string, now = Date.now()): Promise<string> {
  const payload = `${login}|${now + SESSION_HOURS * 3_600_000}`;
  const sig = await crypto.subtle.sign('HMAC', await key(secret), new TextEncoder().encode(payload));
  return `${b64url(new TextEncoder().encode(payload))}.${b64url(sig)}`;
}

/** Returns the reviewer's login if the cookie is valid, unexpired and still allowlisted. */
export async function readSession(cookieValue: string | undefined, secret: string | undefined, now = Date.now()): Promise<string | null> {
  if (!cookieValue || !secret) return null;
  const [p, s] = cookieValue.split('.');
  if (!p || !s) return null;
  try {
    const payloadBytes = fromB64url(p);
    const ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64url(s), payloadBytes);
    if (!ok) return null;
    const [login, exp] = new TextDecoder().decode(payloadBytes).split('|');
    if (!login || !(Number(exp) > now) || !isReviewer(login)) return null;
    return login;
  } catch {
    return null;
  }
}

export function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}; Path=${SESSION_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}`;
}
export const clearSessionCookie = `${SESSION_COOKIE}=; Path=${SESSION_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** Per-session token for destructive actions (delete), so a link on another site can't trigger them. */
export async function actionToken(cookieValue: string, action: string, secret: string): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', await key(secret), new TextEncoder().encode(`${cookieValue}|${action}`));
  return b64url(sig).slice(0, 32);
}
