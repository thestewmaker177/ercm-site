import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';
import { SITE } from './site.config.mjs';

export default defineConfig({
  site: SITE.url,

  // URL scheme, locked: no trailing slashes, ever. /research/2027-01-cnq
  // is the canonical form. `file` output writes research.html rather than
  // research/index.html, which Cloudflare serves at /research directly.
  trailingSlash: 'never',
  // Old URLs keep working (URLs are permanent).
  redirects: {
    '/research/coverage': { status: 301, destination: '/research#coverage' },
  },
  build: { format: 'file' },

  // Every page is prerendered (static) by default. The adapter is here now
  // so Phase 3 can opt individual Markets pages into server rendering
  // without changing the deploy pipeline.
  adapter: cloudflare(),

  vite: {
    plugins: [tailwindcss()],
  },
});
