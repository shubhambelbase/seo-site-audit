#!/usr/bin/env node
// inspect-urls.mjs — inspect every URL in a sitemap (or a text file of URLs)
// Usage:
//   node inspect-urls.mjs https://shuddhatype.space/sitemap-index.xml
//   node inspect-urls.mjs urls.txt
//   node inspect-urls.mjs https://checkyourcut.com/sitemap-index.xml --out report.csv
// Requires Node 18+ (built-in fetch). No dependencies.
// Checks per URL: status, redirects, final URL, response time, title,
// meta description, canonical, meta robots (noindex), H1 count, word count approx.

import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const input = args[0];
const outIdx = args.indexOf('--out');
const outFile = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : 'url-inspection.csv';
const CONCURRENCY = 5;

if (!input) {
  console.error('Usage: node inspect-urls.mjs <sitemap-url | urls.txt> [--out report.csv]');
  process.exit(1);
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'url-inspector/1.0' } });
  return { status: res.status, text: await res.text() };
}

// Recursively collect URLs from sitemap index / sitemap XML
async function collectFromSitemap(url, seen = new Set()) {
  if (seen.has(url)) return [];
  seen.add(url);
  const { status, text } = await fetchText(url);
  if (status !== 200) throw new Error(`Sitemap ${url} returned ${status}`);
  const locs = [...text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1].trim());
  if (text.includes('<sitemapindex')) {
    const all = [];
    for (const child of locs) all.push(...await collectFromSitemap(child, seen));
    return all;
  }
  return locs;
}

async function getUrls() {
  if (/^https?:\/\//.test(input) && input.includes('sitemap')) return collectFromSitemap(input);
  if (/^https?:\/\//.test(input)) return [input];
  const text = await readFile(input, 'utf8');
  return text.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith('http'));
}

const decodeEntities = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
  .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&(apos|#39);/gi, "'")
  .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
const pick = (html, re) => decodeEntities((html.match(re)?.[1] ?? '').replace(/\s+/g, ' ').trim());

async function inspect(url) {
  const started = Date.now();
  const row = { url, status: '', final_url: '', redirected: '', ms: '',
    title: '', description: '', canonical: '', robots_meta: '', h1_count: '', words: '', error: '' };
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': 'url-inspector/1.0' },
    });
    row.status = res.status;
    row.final_url = res.url;
    row.redirected = res.redirected ? 'yes' : 'no';
    row.ms = Date.now() - started;
    const html = await res.text();
    row.title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
    row.description = pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
                   || pick(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    row.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
    row.robots_meta = pick(html, /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']*)["']/i);
    row.h1_count = (html.match(/<h1[\s>]/gi) || []).length;
    const textOnly = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
                         .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                         .replace(/<[^>]+>/g, ' ');
    row.words = textOnly.split(/\s+/).filter(Boolean).length;
  } catch (e) {
    row.ms = Date.now() - started;
    row.error = String(e.message || e);
  }
  return row;
}

const urls = [...new Set(await getUrls())];
if (!urls.length) {
  console.error('No URLs found.');
  process.exit(1);
}
console.log(`Inspecting ${urls.length} URLs...`);

const rows = [];
let i = 0;
async function worker() {
  while (i < urls.length) {
    const url = urls[i++];
    const row = await inspect(url);
    rows.push(row);
    const normUrl = (u) => {
      const x = new URL(u, row.final_url || url);
      x.hash = ''; x.search = '';
      if (x.pathname.length > 1 && x.pathname.endsWith('/')) x.pathname = x.pathname.slice(0, -1);
      return x.origin + x.pathname;
    };
    let canonDiff = false;
    if (row.canonical) {
      try { canonDiff = normUrl(row.canonical) !== normUrl(row.final_url); }
      catch { canonDiff = true; }
    }
    const flag = row.error ? `ERROR ${row.error}`
      : row.status !== 200 ? `HTTP ${row.status}`
      : /noindex/i.test(row.robots_meta) ? 'NOINDEX'
      : row.h1_count !== 1 ? `H1=${row.h1_count}`
      : !row.title ? 'NO TITLE'
      : !row.description ? 'NO DESCRIPTION'
      : canonDiff ? 'CANONICAL DIFFERS'
      : 'ok';
    console.log(`${flag.padEnd(18)} ${row.ms}ms  ${url}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

rows.sort((a, b) => a.url.localeCompare(b.url));
const cols = Object.keys(rows[0]);
const csv = [cols.join(','),
  ...rows.map(r => cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
await writeFile(outFile, csv);
const bad = rows.filter(r => r.error || r.status !== 200 || /noindex/i.test(r.robots_meta));
console.log(`\nDone: ${rows.length} URLs, ${bad.length} problems. Report: ${outFile}`);
