// Cloudflare Worker entry. Two jobs:
//   fetch      every web request, handled by Astro as before.
//   scheduled  the market data refresh, on the cron in wrangler.jsonc.
// Plus a safety net: a visit to a live Markets page triggers a refresh
// in the background if the schedule has fallen behind, so the data
// heals itself even if a scheduled run is missed.

import { handle } from '@astrojs/cloudflare/handler';
import { refreshSnapshot, refreshIfDue, type MarketEnv } from './lib/markets/store';

const LIVE_PATHS = ['/markets/dashboard', '/markets/calendar', '/markets/status'];

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (LIVE_PATHS.includes(pathname) && env.MARKET_DATA) {
      ctx.waitUntil(refreshIfDue(env as MarketEnv).catch((e) => console.error('market refresh (on visit) failed', e)));
    }
    return handle(request, env, ctx);
  },

  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      refreshSnapshot(env as MarketEnv).then(
        (s) => console.log(s ? `market refresh done: ${s.runs[0].ok} fetched, ${s.runs[0].failed.length} failed` : 'market refresh skipped: already running'),
        (e) => console.error('market refresh (scheduled) failed', e),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
