#!/usr/bin/env node
// check-links.mjs — broken internal link + orphan page checker
// Usage: node check-links.mjs https://shuddhatype.space
//        node check-links.mjs https://checkyourcut.com
// Node 18+, no dependencies. Crawls sitemap pages, extracts internal links,
// checks every linked URL's status, and reports:
//   - BROKEN: internal links returning non-200 (with pages linking to them)
//   - ORPHAN: sitemap pages no other page links to
//   - Also: pages in sitemap that error, and linked pages missing from sitemap.

const rawUrl = process.argv[2];
if (!rawUrl) { console.error('Usage: node check-links.mjs https://example.com'); process.exit(1); }
let origin;
try {
  const parsed = new URL(rawUrl);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error('HTTP(S) only');
  origin = parsed.origin;
} catch {
  console.error('Invalid URL. Usage: node check-links.mjs https://example.com');
  process.exit(1);
}
const CONCURRENCY = 5;

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'link-checker/1.0' } });
  return { status: res.status, final: res.url, text: await res.text() };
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
const norm = u => { const x = new URL(u); x.hash = ''; x.search = '';
  let p = x.pathname; if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return x.origin + p; };

const sitemapUrls = [...new Set((await loadSitemapUrls(origin)).map(norm))];
if (!sitemapUrls.length) { console.error('No URLs found in sitemap.'); process.exit(1); }
console.log(`Sitemap: ${sitemapUrls.length} pages. Crawling...`);

// Crawl sitemap pages, extract internal links
const outLinks = new Map();   // page -> Set(linked internal urls)
const statusOf = new Map();   // url -> status
let i = 0;
async function crawlWorker() {
  while (i < sitemapUrls.length) {
    const page = sitemapUrls[i++];
    try {
      const { status, text } = await fetchText(page);
      statusOf.set(page, status);
      const links = new Set();
      for (const m of text.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
        try {
          const u = new URL(m[1], page);
          if (u.origin === origin && !/\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|txt|wasm)$/i.test(u.pathname))
            links.add(norm(u.href));
        } catch {}
      }
      outLinks.set(page, links);
    } catch (e) { statusOf.set(page, 'ERROR ' + e.message); outLinks.set(page, new Set()); }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, crawlWorker));

// Check status of linked URLs not in sitemap
const linked = new Set([...outLinks.values()].flatMap(s => [...s]));
const toCheck = [...linked].filter(u => !statusOf.has(u));
let j = 0;
async function checkWorker() {
  while (j < toCheck.length) {
    const url = toCheck[j++];
    try { const r = await fetch(url, { method: 'GET', headers: { 'user-agent': 'link-checker/1.0' } });
      statusOf.set(url, r.status); await r.text(); }
    catch (e) { statusOf.set(url, 'ERROR ' + e.message); }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, checkWorker));

// Inbound link counts (excluding self-links)
const inbound = new Map(sitemapUrls.map(u => [u, 0]));
for (const [page, links] of outLinks)
  for (const l of links) if (l !== page && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);

const broken = [...linked].filter(u => statusOf.get(u) !== 200);
const orphans = sitemapUrls.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');
const notInSitemap = [...linked].filter(u => !sitemapUrls.includes(u) && statusOf.get(u) === 200);

console.log(`\n=== BROKEN INTERNAL LINKS: ${broken.length} ===`);
for (const b of broken) {
  const from = [...outLinks].filter(([, s]) => s.has(b)).map(([p]) => p);
  console.log(`${statusOf.get(b)}  ${b}\n   linked from: ${from.join(', ')}`);
}
console.log(`\n=== ORPHAN PAGES (in sitemap, no internal links in): ${orphans.length} ===`);
orphans.forEach(o => console.log('  ' + o));
console.log(`\n=== LINKED BUT NOT IN SITEMAP: ${notInSitemap.length} ===`);
notInSitemap.forEach(o => console.log('  ' + o));
console.log(`\n=== LOWEST INBOUND LINKS ===`);
[...inbound].sort((a, b) => a[1] - b[1]).slice(0, 10)
  .forEach(([u, n]) => console.log(`  ${n}  ${u}`));
console.log(`\nDone. ${sitemapUrls.length} sitemap pages, ${linked.size} internal URLs linked.`);
