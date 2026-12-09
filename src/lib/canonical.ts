// One public address. The site launched on ercm-site.<account>.workers.dev
// and moved to ercm.ca. GitHub sign-in only returns to addresses listed in
// the OAuth app, so the CMS and reviewer pages must always run on the real
// domain. The Worker's own workers.dev address (<worker>.<account>.workers.dev)
// is sent there, path and query intact. Preview builds of other branches live
// on <prefix>-<worker>.<account>.workers.dev and are left alone so they can be
// reviewed. Local development (localhost, 127.0.0.1) is never redirected.
import { SITE } from '../../site.config.mjs';

export const CANONICAL = new URL(SITE.url);

/** The canonical URL for a request on an old workers.dev address, or null. */
export function canonicalRedirect(url: URL): string | null {
  if (!url.hostname.endsWith('.workers.dev') || url.hostname.split('.')[0] !== SITE.workerName) return null;
  return new URL(url.pathname + url.search + url.hash, CANONICAL).href;
}

/** Same rule, as a one-line script for static pages (which do not run the Worker). */
export const CANONICAL_SCRIPT =
  `if(location.hostname.endsWith('.workers.dev')&&location.hostname.split('.')[0]===${JSON.stringify(SITE.workerName)})` +
  `location.replace(${JSON.stringify(CANONICAL.origin)}+location.pathname+location.search+location.hash);`;
