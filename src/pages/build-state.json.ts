// /build-state.json: written once at build time. Records the date-driven
// state the pre-built pages were rendered with (e.g. whether the Join
// button is loud). The hourly job compares it with the state NOW and
// rebuilds the site when they differ. See src/lib/rebuild.ts.
import type { APIRoute } from 'astro';
import { dateState } from '../lib/rebuild';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(JSON.stringify({ state: dateState(), builtAt: new Date().toISOString() }), {
    headers: { 'Content-Type': 'application/json' },
  });
