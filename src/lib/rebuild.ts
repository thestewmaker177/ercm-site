// Date-driven rebuilds. Pre-built pages bake in anything that depends on
// today's date (the Join button, program page wording). When that state
// changes, the hourly job triggers a rebuild through a Cloudflare Deploy
// Hook, so the pages catch up within about an hour, with nobody involved.
//
// To add something date-driven to pre-built pages, add it to dateState().

import { programPhase } from './settings';

export function dateState(now = new Date()): string {
  return `program:${programPhase(undefined, now)}`;
}

const LAST_TRIGGER_KEY = 'rebuild:last-trigger';

export interface RebuildEnv {
  ASSETS: Fetcher;
  MARKET_DATA: KVNamespace;
  DEPLOY_HOOK_URL?: string;
}

/** Returns what happened, for the logs. */
export async function rebuildIfStale(env: RebuildEnv, now = new Date()): Promise<string> {
  const current = dateState(now);
  let built: string | undefined;
  try {
    const res = await env.ASSETS.fetch('https://assets.local/build-state.json');
    built = res.ok ? ((await res.json()) as { state: string }).state : undefined;
  } catch { /* fall through */ }
  if (built === current) return `up to date (${current})`;
  if (!env.DEPLOY_HOOK_URL) return `state changed (${built} -> ${current}) but DEPLOY_HOOK_URL is not set`;

  // At most one trigger every 2 hours, so a failing build can't loop.
  const last = await env.MARKET_DATA.get(LAST_TRIGGER_KEY);
  if (last && now.valueOf() - Number(last) < 2 * 3_600_000) return `rebuild already requested (${built} -> ${current})`;
  await env.MARKET_DATA.put(LAST_TRIGGER_KEY, String(now.valueOf()), { expirationTtl: 86_400 });
  const res = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
  return `rebuild requested (${built} -> ${current}): HTTP ${res.status}`;
}
