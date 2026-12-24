// ─────────────────────────────────────────────────────────────
// UACMS site config: the ONE place for values that change when
// the repo moves to a club account, the domain is bought, or
// reviewers change. Everything else in the codebase reads from here.
// ─────────────────────────────────────────────────────────────

export const SITE = {
  shortName: 'UACMS',
  name: 'University of Alberta Capital Markets Society',
  affiliation: 'A student group at the University of Alberta',

  // Live URL. Used for canonical URLs and as the CMS "view live site" link.
  url: 'https://uacms.ca',

  // Earlier addresses. Any visit to one is redirected to `url`, path intact.
  oldDomains: ['ercm.ca', 'www.ercm.ca'],

  // Repo location. On transfer to a club GitHub account, change `owner`
  // here (and reconnect the Cloudflare build). Decap CMS reads this in Phase 1.
  repo: {
    owner: 'thestewmaker177',
    name: 'ercm-site',
    branch: 'main',
  },

  // The Cloudflare Worker's name (wrangler.jsonc "name"). Its workers.dev
  // address redirects to `url`; preview builds of other branches do not.
  workerName: 'ercm-site',

  // Pre-launch: keep search engines out of the workers.dev preview.
  // Flip to true at launch in Phase 6.
  indexable: false,

  // GitHub usernames allowed to read Analyst Program applications at
  // /admin/applications. Reviewers need a free GitHub account but NO
  // access to this repo. Case doesn't matter.
  applicationReviewers: ['thestewmaker177', 'mmbullbear'],
};
