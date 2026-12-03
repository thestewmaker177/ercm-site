// /sitemap.xml, generated at build time: every public page, plus every
// real report, indicator, weekly note and event. Placeholder content,
// private pages and internal pages are left out.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../../site.config.mjs';
import { SECTIONS } from '../lib/nav';
import { EXPLAINERS } from '../lib/markets/explainers';

export const prerender = true;

export const GET: APIRoute = async () => {
  const iso = (d?: Date) => (d ? d.toISOString().slice(0, 10) : undefined);
  const urls: { path: string; lastmod?: string }[] = [
    { path: '/' },
    ...SECTIONS.flatMap((s) => [{ path: s.href }, ...s.pages.map((p) => ({ path: p.href }))]),
    { path: '/program/privacy' },
    ...EXPLAINERS.map((e) => ({ path: `/markets/calendar/${e.slug}` })),
  ];
  for (const r of await getCollection('reports', ({ data }) => !data.draft && !data.placeholder)) urls.push({ path: `/research/${r.id}`, lastmod: iso(r.data.date) });
  for (const i of await getCollection('indicators', ({ data }) => !data.draft && !data.placeholder)) urls.push({ path: `/quant/${i.id}`, lastmod: iso(i.data.testedOn ?? i.data.date) });
  for (const n of await getCollection('notes', ({ data }) => !data.draft && !data.placeholder)) urls.push({ path: `/markets/notes/${n.id}`, lastmod: iso(n.data.date) });
  for (const e of await getCollection('events', ({ data }) => !data.draft && !data.placeholder)) urls.push({ path: `/connect/events/${e.id}` });

  const seen = new Set<string>();
  const xml = urls
    .filter((u) => (seen.has(u.path) ? false : (seen.add(u.path), true)))
    .map((u) => `  <url><loc>${new URL(u.path, SITE.url).href}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
