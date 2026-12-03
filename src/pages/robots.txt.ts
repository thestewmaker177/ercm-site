// /robots.txt, generated at build time from SITE.indexable.
// Pre-launch: everything disallowed. At launch: allowed, with the sitemap.
import type { APIRoute } from 'astro';
import { SITE } from '../../site.config.mjs';

export const prerender = true;

export const GET: APIRoute = () => {
  const body = SITE.indexable
    ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /oauth\n\nSitemap: ${new URL('/sitemap.xml', SITE.url).href}\n`
    : `# Pre-launch: keep this preview out of search engines.\n# Set SITE.indexable to true in site.config.mjs at launch.\nUser-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
