// ─────────────────────────────────────────────────────────────
// SITE MAP: single source for the header and footer navigation.
// URLs here are permanent. Changing one later means adding a redirect.
//
// `built` recorded which pages were still placeholders during the build
// phases. Every page is now real; a new section added later should get
// its own page file in src/pages/.
//
// `requires` ties a page to a Site settings switch (src/lib/settings.ts):
// while the switch is off, the page drops out of every menu and the sitemap.
// ─────────────────────────────────────────────────────────────
import { FEATURES } from './settings';

export interface Page {
  label: string;
  href: string;
  phase: number;
  blurb: string;
  built?: boolean;
  requires?: keyof typeof FEATURES;
}

export interface Section {
  label: string;
  href: string;
  group: 'public' | 'club';
  intro: string;
  phase: number;
  built?: boolean;
  pages: Page[];
}

const ALL_SECTIONS: Section[] = [
  {
    label: 'Research',
    href: '/research',
    group: 'public',
    phase: 2,
    built: true, // src/pages/research/index.astro
    intro: 'Equity research written by UACMS analysts, free to read. Search and filter every report we have published.',
    pages: [
      { label: 'Track record', href: '/research/track-record', phase: 2, built: true, requires: 'research', blurb: 'How each published call has played out, with a small-sample caveat.' },
    ],
  },
  {
    label: 'Markets',
    href: '/markets',
    group: 'public',
    phase: 3,
    built: true, // src/pages/markets/index.astro
    intro: 'Live macro and market tools that update themselves.',
    pages: [
      { label: 'Macro dashboard', href: '/markets/dashboard', phase: 3, built: true, blurb: 'Macro series and our published growth/inflation regime classification.' },
      { label: 'Calendar', href: '/markets/calendar', phase: 3, built: true, blurb: 'Economic releases, earnings for covered names and the next three catalysts.' },
      { label: 'Heatmaps', href: '/markets/heatmaps', phase: 3, built: true, blurb: 'TSX, S&P 500, TSX energy and FX at a glance.' },
      { label: 'Weekly notes', href: '/markets/notes', phase: 3, built: true, blurb: 'A dated weekly read on markets.' },
    ],
  },
  {
    label: 'Quant Lab',
    href: '/quant',
    group: 'public',
    phase: 5,
    built: true,
    intro: 'Technical-analysis indicators built and tested by UACMS, published with their logic and robustness results.',
    pages: [
      { label: 'Methodology', href: '/quant/methodology', phase: 5, built: true, blurb: 'How every indicator is built, tested and reported.' },
    ],
  },
  {
    label: 'Analyst Program',
    href: '/program',
    group: 'club',
    phase: 4,
    built: true,
    intro: 'For students with some finance or accounting experience. Every analyst completes a full report; the top reports are published here.',
    pages: [
      { label: 'Apply', href: '/program/apply', phase: 4, built: true, blurb: 'Application form with open, close and decision dates.' },
    ],
  },
  {
    label: 'Our Team',
    href: '/about', // URL kept from launch; the section was renamed from "About"
    group: 'club',
    phase: 4,
    built: true,
    intro: 'Who UACMS is and where our people go.',
    pages: [
      { label: 'People', href: '/about/team', phase: 4, built: true, blurb: 'Presidents and analysts by sector.' },
      { label: 'Outcomes', href: '/about/outcomes', phase: 4, built: true, requires: 'placements', blurb: 'Where our analysts go after the program.' },
    ],
  },
  {
    label: 'Connect',
    href: '/connect',
    group: 'club',
    phase: 4,
    built: true,
    intro: 'Events, partners and sponsorship, and how to reach us.',
    pages: [
      { label: 'Events', href: '/connect/events', phase: 4, built: true, blurb: 'Upcoming and past events.' },
      { label: 'Partners', href: '/connect/partners', phase: 4, built: true, blurb: 'Organisations we work with, and how to sponsor UACMS.' },
      { label: 'Contact', href: '/connect/contact', phase: 4, built: true, blurb: 'Get in touch.' },
    ],
  },
];

/** The site map as visitors see it: pages behind a switch that is off are left out. */
export const SECTIONS: Section[] = ALL_SECTIONS.map((s) => ({
  ...s,
  pages: s.pages.filter((p) => !p.requires || FEATURES[p.requires]),
}));

/** Normalise a pathname so /research, /research.html and /research/ all match. */
export function normalise(path: string): string {
  const p = path.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/+$/, '');
  return p === '' ? '/' : p;
}

export function isActive(current: string, href: string): boolean {
  const c = normalise(current);
  return c === href || c.startsWith(href + '/');
}
