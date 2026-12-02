// ─────────────────────────────────────────────────────────────
// ERCM site config: the ONE place for values that change when
// the repo moves to a club account, the domain is bought, or
// recruiting opens. Everything else in the codebase reads from here.
// ─────────────────────────────────────────────────────────────

export const SITE = {
  shortName: 'ERCM',
  name: 'Equity Research & Capital Markets',
  affiliation: 'A student group at the University of Alberta',

  // PLACEHOLDER: replace with the workers.dev URL after first deploy,
  // then with the custom domain in Phase 6. Used for canonical URLs.
  url: 'https://ercm-site.workers.dev',

  // Repo location. On transfer to a club GitHub account, change `owner`
  // here (and reconnect the Cloudflare build). Decap CMS reads this in Phase 1.
  repo: {
    owner: 'thestewmaker177',
    name: 'ercm-site',
    branch: 'main',
  },

  // Pre-launch: keep search engines out of the workers.dev preview.
  // Flip to true at launch in Phase 6.
  indexable: false,

  // TEMPORARY manual switch for the loud Join button. Phase 4 replaces this
  // with the application open/close dates, so it flips itself.
  recruiting: false,
};
