#!/usr/bin/env node
// site-audit.mjs — all-in-one SEO audit for every sitemap page
// Usage: node site-audit.mjs https://shuddhatype.space
// Checks: status, response time, title/description presence+length+duplicates,
// canonical, noindex, H1 count, word count (thin pages), OG tags,
// JSON-LD schema validity, images missing alt, broken internal links, orphans.
// Node 18+, no dependencies. Writes site-audit.csv.

import { writeFile } from 'node:fs/promises';
const rawUrl = process.argv[2];
if (!rawUrl) { console.error('Usage: node site-audit.mjs https://example.com'); process.exit(1); }
let origin;
try {
  const parsed = new URL(rawUrl);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error('HTTP(S) only');
  origin = parsed.origin;
} catch {
  console.error('Invalid URL. Usage: node site-audit.mjs https://example.com');
  process.exit(1);
}
const CONCURRENCY = 5;

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'site-audit/1.0' } });
  return { status: r.status, final: r.url, text: await r.text() };
}
async function collectSitemap(url, seen = new Set()) {
  if (seen.has(url)) return [];
  seen.add(url);
  const { status, text } = await fetchText(url);
  if (status !== 200) throw new Error(`Sitemap ${url} -> ${status}`);
  const locs = [...text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1].trim());
  if (!locs.length) throw new Error(`No <loc> entries found in ${url}`);
  if (text.includes('<sitemapindex')) {
    const all = [];
    for (const c of locs) all.push(...await collectSitemap(c, seen));
    return all;
  }
  return locs;
}
async function loadSitemapUrls(base) {
  const candidates = [base + '/sitemap-index.xml', base + '/sitemap.xml'];
  for (const candidate of candidates) {
    try { return await collectSitemap(candidate); } catch {}
  }
  throw new Error(`No sitemap found at ${candidates.join(' or ')}`);
}
const decodeEntities = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
  .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&(apos|#39);/gi, "'")
  .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
const norm = u => { const x = new URL(u); x.hash = ''; x.search = '';
  let p = x.pathname; if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return x.origin + p; };
const pick = (h, re) => decodeEntities((h.match(re)?.[1] ?? '').replace(/\s+/g, ' ').trim());
const metaVal = (h, attr, val) =>
  pick(h, new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']*)["']`, 'i')) ||
  pick(h, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+${attr}=["']${val}["']`, 'i'));

const urls = [...new Set((await loadSitemapUrls(origin)).map(norm))];
if (!urls.length) { console.error('No URLs found in sitemap.'); process.exit(1); }
console.log(`Auditing ${urls.length} pages on ${origin}...`);

const pages = [];
let i = 0;
async function worker() {
  while (i < urls.length) {
    const url = urls[i++];
    const t = Date.now();
    const p = { url, issues: [] };
    try {
      const { status, final, text: html } = await fetchText(url);
      p.status = status; p.ms = Date.now() - t;
      if (status !== 200) p.issues.push(`HTTP ${status}`);
      if (norm(final) !== url) p.issues.push(`redirects to ${final}`);
      p.title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
      p.description = metaVal(html, 'name', 'description');
      p.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
      p.robots = metaVal(html, 'name', 'robots');
      p.h1 = (html.match(/<h1[\s>]/gi) || []).length;
      p.ogTitle = metaVal(html, 'property', 'og:title');
      p.ogImage = metaVal(html, 'property', 'og:image');
      const textOnly = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
      p.words = textOnly.split(/\s+/).filter(Boolean).length;
      // images without alt
      const imgs = [...html.matchAll(/<img\s[^>]*>/gi)].map(m => m[0]);
      p.images = imgs.length;
      p.imagesNoAlt = imgs.filter(t => !/alt=["'][^"']+["']/i.test(t)).length;
      // JSON-LD validity
      p.schemaBlocks = 0; p.schemaTypes = [];
      for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        p.schemaBlocks++;
        try { const j = JSON.parse(m[1]);
          const items = Array.isArray(j) ? j : (j['@graph'] || [j]);
          items.forEach(x => x['@type'] && p.schemaTypes.push(x['@type']));
        } catch { p.issues.push('INVALID JSON-LD schema'); }
      }
      // internal links
      p.links = new Set();
      for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
        try { const u = new URL(m[1], url);
          if (u.origin === origin && !/\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|txt|wasm)$/i.test(u.pathname))
            p.links.add(norm(u.href));
        } catch {}
      }
      if (!p.title) p.issues.push('no title');
      else if (p.title.length > 60) p.issues.push(`title long (${p.title.length})`);
      else if (p.title.length < 15) p.issues.push(`title short (${p.title.length})`);
      if (!p.description) p.issues.push('no meta description');
      else if (p.description.length > 160) p.issues.push(`description long (${p.description.length})`);
      else if (p.description.length < 50) p.issues.push(`description short (${p.description.length})`);
      if (!p.canonical) p.issues.push('no canonical');
      else {
        try { if (norm(new URL(p.canonical, url).href) !== url) p.issues.push('canonical differs'); }
        catch { p.issues.push('invalid canonical'); }
      }
      if (/noindex/i.test(p.robots)) p.issues.push('NOINDEX');
      if (p.h1 !== 1) p.issues.push(`H1 count ${p.h1}`);
      if (p.words < 300) p.issues.push(`thin content (${p.words} words)`);
      if (!p.ogTitle) p.issues.push('no og:title');
      if (!p.ogImage) p.issues.push('no og:image');
      if (p.imagesNoAlt) p.issues.push(`${p.imagesNoAlt}/${p.images} images missing alt`);
      if (p.ms > 2000) p.issues.push(`slow (${p.ms}ms)`);
    } catch (e) { p.status = 'ERROR'; p.ms = Date.now() - t; p.issues.push('fetch error: ' + e.message); p.links = new Set(); }
    pages.push(p);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// Duplicates
for (const field of ['title', 'description']) {
  const seen = new Map();
  for (const p of pages) {
    if (!p[field]) continue;
    if (seen.has(p[field])) { p.issues.push(`duplicate ${field} (also ${seen.get(p[field])})`); }
    else seen.set(p[field], p.url);
  }
}
// Broken internal links + orphans
const statusOf = new Map(pages.map(p => [p.url, p.status]));
const linked = new Set(pages.flatMap(p => [...p.links]));
const extra = [...linked].filter(u => !statusOf.has(u));
let j = 0;
async function checkWorker() {
  while (j < extra.length) { const u = extra[j++];
    try { const r = await fetch(u, { headers: { 'user-agent': 'site-audit/1.0' } });
      statusOf.set(u, r.status); await r.text(); }
    catch { statusOf.set(u, 'ERROR'); } }
}
await Promise.all(Array.from({ length: CONCURRENCY }, checkWorker));
const inbound = new Map(urls.map(u => [u, 0]));
for (const p of pages) for (const l of p.links)
  if (l !== p.url && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);
const broken = [...linked].filter(u => statusOf.get(u) !== 200);
const orphans = urls.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');

// Report
pages.sort((a, b) => a.url.localeCompare(b.url));
let totalIssues = 0;
for (const p of pages) {
  totalIssues += p.issues.length;
  console.log(`${p.issues.length ? '⚠ ' : '✓ '}${p.url}  (${p.ms}ms, ${p.words ?? '?'} words, schema: ${p.schemaTypes?.join('/') || 'none'})`);
  p.issues.forEach(x => console.log('    - ' + x));
}
console.log(`\n=== BROKEN INTERNAL LINKS: ${broken.length} ===`);
broken.forEach(b => console.log(`  ${statusOf.get(b)} ${b}  <- ${pages.filter(p => p.links.has(b)).map(p => p.url).join(', ')}`));
console.log(`=== ORPHAN PAGES: ${orphans.length} ===`);
orphans.forEach(o => console.log('  ' + o));
console.log(`\nSUMMARY: ${pages.length} pages, ${totalIssues} page issues, ${broken.length} broken links, ${orphans.length} orphans.`);

const cols = ['url','status','ms','words','h1','title','description','canonical','robots','og_image','images','images_no_alt','schema_types','inbound_links','issues'];
const csv = [cols.join(','), ...pages.map(p => [
  p.url, p.status, p.ms, p.words ?? '', p.h1 ?? '', p.title ?? '', p.description ?? '',
  p.canonical ?? '', p.robots ?? '', p.ogImage ?? '', p.images ?? '', p.imagesNoAlt ?? '',
  (p.schemaTypes || []).join('/'), inbound.get(p.url), p.issues.join('; ')
].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
await writeFile('site-audit.csv', csv);
console.log('Report: site-audit.csv');
