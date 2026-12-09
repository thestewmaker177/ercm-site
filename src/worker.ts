// Cloudflare Worker entry.
//   fetch      every web request, handled by Astro.
//   scheduled  two crons (see wrangler.jsonc):
//     every 4 hours  market data refresh + application retention purge
//     every hour     rebuild the site if date-driven state changed
//                    (e.g. applications just opened, so Join goes gold),
//                    and retry market data if the last run had failures
// Plus a safety net: a visit to a live Markets page refreshes market
// data in the background if the schedule has fallen behind.

import { handle } from '@astrojs/cloudflare/handler';
import { refreshSnapshot, refreshIfDue, type MarketEnv } from './lib/markets/store';
import { rebuildIfStale, type RebuildEnv } from './lib/rebuild';
import { purgeExpired } from './lib/applications/store';
import { todayIso } from './lib/markets/time';
import { canonicalRedirect } from './lib/canonical';

const LIVE_PATHS = ['/', '/markets/dashboard', '/markets/calendar', '/markets/status'];
const MARKET_CRON = '17 */4 * * *';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    // Old or secondary address (ercm.ca, www, workers.dev): send to uacms.ca.
    const moved = canonicalRedirect(url);
    if (moved) return Response.redirect(moved, 301);
    if (LIVE_PATHS.includes(pathname) && env.MARKET_DATA) {
      ctx.waitUntil(refreshIfDue(env as MarketEnv).catch((e) => console.error('market refresh (on visit) failed', e)));
    }
    return handle(request, env, ctx);
  },

  async scheduled(controller, env, ctx) {
    if (controller.cron === MARKET_CRON) {
      ctx.waitUntil(
        refreshSnapshot(env as MarketEnv).then(
          (s) => console.log(s ? `market refresh done: ${s.runs[0].ok} fetched, ${s.runs[0].failed.length} failed` : 'market refresh skipped: already running'),
          (e) => console.error('market refresh (scheduled) failed', e),
        ),
      );
      if (env.APPLICATIONS) {
        ctx.waitUntil(
          purgeExpired(env.APPLICATIONS, todayIso()).then(
            (n) => console.log(`application retention: ${n} deleted`),
            (e) => console.error('application retention failed', e),
          ),
        );
      }
      return;
    }
    // Hourly
    ctx.waitUntil(refreshIfDue(env as MarketEnv).catch((e) => console.error('market refresh (hourly retry) failed', e)));
    ctx.waitUntil(
      rebuildIfStale(env as unknown as RebuildEnv).then(
        (msg) => console.log(`date-driven rebuild: ${msg}`),
        (e) => console.error('date-driven rebuild check failed', e),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
