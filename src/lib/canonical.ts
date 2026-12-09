// One public address: SITE.url (uacms.ca). GitHub sign-in only returns to
// addresses listed in the OAuth app, so the CMS and reviewer pages must always
// run on the real domain. These are sent there, path and query intact:
//   - old domains in SITE.oldDomains (ercm.ca, www.ercm.ca)
//   - www. in front of the real domain (www.uacms.ca)
//   - the Worker's own workers.dev address (<worker>.<account>.workers.dev)
// Preview builds of other branches live on <prefix>-<worker>.<account>.workers.dev
// and are left alone so they can be reviewed. Local development (localhost,
// 127.0.0.1) is never redirected.
import { SITE } from '../../site.config.mjs';

export const CANONICAL = new URL(SITE.url);
const MOVED = [...SITE.oldDomains, `www.${CANONICAL.hostname}`];

function isMoved(hostname: string): boolean {
  if (MOVED.includes(hostname)) return true;
  return hostname.endsWith('.workers.dev') && hostname.split('.')[0] === SITE.workerName;
}

/** The canonical URL for a request on an old or secondary address, or null. */
export function canonicalRedirect(url: URL): string | null {
  if (!isMoved(url.hostname)) return null;
  return new URL(url.pathname + url.search + url.hash, CANONICAL).href;
}

/** Same rule, as a one-line script for static pages (which do not run the Worker). */
export const CANONICAL_SCRIPT =
  `(function(h){if(${JSON.stringify(MOVED)}.indexOf(h)>-1||(h.slice(-12)==='.workers.dev'&&h.split('.')[0]===${JSON.stringify(SITE.workerName)}))` +
  `location.replace(${JSON.stringify(CANONICAL.origin)}+location.pathname+location.search+location.hash)})(location.hostname);`;
