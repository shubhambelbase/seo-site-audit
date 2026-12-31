// tests/smoke.mjs — zero-dependency syntax, import, and end-to-end smoke checks
// Runs on Node 18+ across Linux, macOS, and Windows: node tests/smoke.mjs

import http from 'node:http';
import vm from 'node:vm';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assert = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); };

// CRC32 helper for validating the store-only ZIP output without external libs
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = crcTable[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function readStoreZip(buf) {
  const entries = {};
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 0;
  while (pos + 4 <= buf.length && view.getUint32(pos, true) === 0x04034b50) {
    const flags = view.getUint16(pos + 6, true);
    const method = view.getUint16(pos + 8, true);
    const expectedCrc = view.getUint32(pos + 14, true);
    const compSize = view.getUint32(pos + 18, true);
    const uncompSize = view.getUint32(pos + 22, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    assert(method === 0, 'ZIP method should be store (0)');
    assert((flags & 0x0800) !== 0, 'ZIP UTF-8 flag should be set');
    assert(compSize === uncompSize, 'ZIP store sizes must match');
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = buf.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const data = buf.subarray(dataStart, dataStart + compSize);
    assert(crc32(data) === expectedCrc, `ZIP CRC32 mismatch for ${name}`);
    entries[name] = data.toString('utf8');
    pos = dataStart + compSize;
  }
  const eocdOffset = buf.length - 22;
  assert(eocdOffset >= pos && view.getUint32(eocdOffset, true) === 0x06054b50, 'ZIP EOCD header missing');
  assert(view.getUint16(eocdOffset + 10, true) === Object.keys(entries).length, 'ZIP entry count mismatch');
  return entries;
}

// 1. Check syntax and zero-dependency rule on all root scripts
const rootFiles = (await readdir(ROOT)).filter(f => /\.(mjs|js)$/.test(f)).sort();
assert(rootFiles.length >= 12, `expected at least 12 scripts, found ${rootFiles.length}`);
for (const file of rootFiles) {
  const full = path.join(ROOT, file);
  await execFileAsync(process.execPath, ['--check', full]);
  if (file.endsWith('.mjs')) {
    const src = await readFile(full, 'utf8');
    for (const m of src.matchAll(/import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
      assert(m[1].startsWith('node:'), `${file} imports non-builtin module: ${m[1]}`);
    }
  }
}
console.log(`PASS syntax & zero-dependency check (${rootFiles.length} scripts)`);

// 2. Local mock HTTP server (no external network calls)
const words = n => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const bigPng = Buffer.alloc(210 * 1024, 0x41);
const smallWebp = Buffer.alloc(12 * 1024, 0x42);
let baseUrl = '';

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/sitemap-index.xml') { res.writeHead(404); res.end('no'); return; }
  if (urlPath === '/sitemap.xml') {
    res.writeHead(200, { 'content-type': 'application/xml' });
    res.end(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>${baseUrl}/</loc></url>
      <url><loc>${baseUrl}/guide-a</loc></url>
      <url><loc>${baseUrl}/guide-b</loc></url>
      <url><loc>${baseUrl}/orphan</loc></url>
    </urlset>`);
    return;
  }
  if (urlPath === '/big.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(bigPng); return; }
  if (urlPath === '/hero.webp') { res.writeHead(200, { 'content-type': 'image/webp' }); res.end(smallWebp); return; }
  if (urlPath === '/') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><head>
      <title>Static Site SEO Audit &amp; Check Guide</title>
      <meta name="description" content="A clean test homepage description that comfortably passes the minimum fifty character length requirement.">
      <link rel="canonical" href="${baseUrl}/">
      <meta content="Home" property="og:title">
      <meta property="og:description" content="Home social description.">
      <meta property="og:image" content="${baseUrl}/hero.webp">
      <meta name="twitter:card" content="summary_large_image">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Test — Home"}</script>
    </head><body>
      <h1>Main Home &amp; Audit</h1>
      <img src="/hero.webp" alt="Hero banner" loading="lazy" width="800" height="400">
      <p>Check our pricing details before starting. ${words(310)}</p>
      <p>Already linked <a href="/docs">documentation</a> should not be suggested.</p>
      <a href="/guide-a">Guide A</a><a href="/guide-b">Guide B</a><a href="/broken">Broken</a><a href="/unlisted">Unlisted</a>
    </body></html>`);
    return;
  }
  if (urlPath === '/guide-a') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><head>
      <title>Technical SEO Sitemap Audit Checklist</title>
      <meta content="Complete technical SEO sitemap audit checklist covering broken links, duplicate titles, and indexing rules." name="description">
      <link rel="canonical" href="/guide-a">
      <meta property="og:title" content="Guide A">
      <meta property="og:description" content="Guide A OG description">
      <meta property="og:image" content="${baseUrl}/hero.webp">
      <meta name="twitter:card" content="summary">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":"Guide A"}</script>
    </head><body>
      <h1>Technical SEO Sitemap Audit Checklist</h1>
      <h2>Overview</h2><h4>Skipped</h4>
      <img src="/big.png">
      <p>Read the getting started guide. ${words(310)}</p>
    </body></html>`);
    return;
  }
  if (urlPath === '/guide-b') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><head>
      <title>Technical SEO Sitemap Audit Tutorial</title>
      <meta name="description" content="Step-by-step technical SEO sitemap audit tutorial covering meta descriptions, headings, and structured data.">
      <link rel="canonical" href="${baseUrl}/guide-b">
      <meta property="og:title" content="Guide B">
      <meta property="og:image" content="${baseUrl}/hero.webp">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":["Article","HowTo"],"headline":"Guide B"}</script>
    </head><body>
      <h1>Technical SEO Sitemap Audit Tutorial</h1>
      <p>${words(310)}</p>
    </body></html>`);
    return;
  }
  if (urlPath === '/orphan') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><head>
      <title>Orphan Staging Page Here</title>
      <meta name="description" content="Short">
      <meta name="robots" content="noindex">
      <script type="application/ld+json">{bad json</script>
    </head><body><h2></h2><img src="/big.png"><p>${words(20)}</p></body></html>`);
    return;
  }
  if (urlPath === '/unlisted') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><html><head><title>Unlisted Valid Page</title></head><body><h1>Unlisted</h1><p>${words(305)}</p></body></html>`);
    return;
  }
  res.writeHead(404); res.end('missing');
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
baseUrl = `http://127.0.0.1:${server.address().port}`;
const work = await mkdtemp(path.join(tmpdir(), 'seo-smoke-'));

async function runConsole(fileName, transform = c => c) {
  const code = transform(await readFile(path.join(ROOT, fileName), 'utf8'));
  const logs = [];
  const downloads = [];
  const blobs = new Map();
  let seq = 0;
  class MockURL extends URL {
    static createObjectURL(blob) {
      const id = `blob:mock-${++seq}`;
      blobs.set(id, blob);
      return id;
    }
  }
  const sandbox = {
    location: { origin: baseUrl, host: new URL(baseUrl).host, protocol: 'http:' },
    URL: MockURL, Blob, TextEncoder, Uint8Array, DataView, ArrayBuffer, setTimeout,
    console: {
      log: (...a) => logs.push(a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ')),
      warn: (...a) => logs.push('WARN ' + a.join(' ')),
      error: (...a) => logs.push('ERR ' + a.join(' ')),
      table: rows => logs.push('TABLE ' + rows.length),
    },
    fetch: (u, opts) => {
      if (String(u).startsWith('https://api.indexnow.org')) throw new Error('Must not call live IndexNow');
      return fetch(new URL(u, baseUrl).href, opts);
    },
    document: {
      createElement: () => ({
        href: '', download: '',
        click() { downloads.push({ name: this.download, blob: blobs.get(this.href) }); },
      }),
    },
  };
  await vm.runInNewContext(code, sandbox);
  await new Promise(resolve => setTimeout(resolve, 400));
  return { output: logs.join('\n'), downloads };
}

try {
  // No-arg CLI usage handling
  for (const script of ['site-audit.mjs', 'check-links.mjs']) {
    let failed = false;
    try { await execFileAsync(process.execPath, [path.join(ROOT, script)], { cwd: work }); }
    catch (e) {
      failed = true;
      assert(e.code === 1 && e.stderr.includes('Usage:') && !e.stderr.includes('TypeError'), `${script} no-arg usage`);
    }
    assert(failed, `${script} should fail with no args`);
  }

  // CLI smoke checks
  const sa = await execFileAsync(process.execPath, [path.join(ROOT, 'site-audit.mjs'), baseUrl], { cwd: work });
  assert(sa.stdout.includes('BROKEN INTERNAL LINKS: 2') && sa.stdout.includes('ORPHAN PAGES: 1'), 'site-audit.mjs');
  const iu = await execFileAsync(process.execPath, [path.join(ROOT, 'inspect-urls.mjs'), `${baseUrl}/sitemap.xml`, '--out', 'inspect.csv'], { cwd: work });
  assert(iu.stdout.includes('ok') && iu.stdout.includes('NOINDEX') && !iu.stdout.includes('CANONICAL DIFFERS'), 'inspect-urls.mjs');
  const cl = await execFileAsync(process.execPath, [path.join(ROOT, 'check-links.mjs'), baseUrl], { cwd: work });
  assert(cl.stdout.includes('BROKEN INTERNAL LINKS: 2') && cl.stdout.includes('LINKED BUT NOT IN SITEMAP: 1'), 'check-links.mjs');
  console.log('PASS CLI scripts (site-audit.mjs, inspect-urls.mjs, check-links.mjs)');

  // All-in-one ZIP toolkit (default)
  const r = await runConsole('site-audit-console.js');
  assert(r.downloads.length === 1 && r.downloads[0].name.endsWith('-seo-reports.zip'), 'single ZIP download');
  assert(!r.downloads[0].name.includes(':'), 'ZIP filename is Windows-safe');
  const entries = readStoreZip(Buffer.from(await r.downloads[0].blob.arrayBuffer()));
  for (const name of ['site-audit.csv', 'serp-preview.csv', 'image-audit.csv', 'heading-outline.csv', 'schema-report.csv', 'schema-dump.json', 'cannibalization.csv']) {
    assert(name in entries, `missing ${name} in ZIP`);
  }
  assert(entries['site-audit.csv'].includes('Static Site SEO Audit & Check Guide'), 'decoded HTML entity');
  assert(entries['image-audit.csv'].includes('oversized (210 KB)'), 'oversized image check');
  assert(entries['heading-outline.csv'].includes('skips H2 -> H4'), 'heading skip check');
  assert(JSON.parse(entries['schema-dump.json'])[baseUrl + '/'][0].name === 'Test — Home', 'UTF-8 JSON inside ZIP');
  assert(r.output.includes('Orphan pages: 1') && !r.output.match(/Orphan pages: 1\n\s+http:\/\/127\.0\.0\.1:\d+\/\n/), 'homepage not orphan');
  console.log('PASS site-audit-console.js (7-report ZIP validated)');

  // Standalone console scripts
  for (const file of [
    'check-links-console.js',
    'internal-link-suggester-console.js',
    'serp-preview-console.js',
    'image-audit-console.js',
    'heading-outline-console.js',
    'schema-extractor-console.js',
    'cannibalization-finder-console.js',
  ]) {
    const res = await runConsole(file);
    assert(res.output.length > 0 && !res.output.includes('ERR '), `${file} failed: ${res.output}`);
  }
  const inNoKey = await runConsole('indexnow-submitter-console.js');
  assert(inNoKey.output.includes('ERR Set KEY first'), 'indexnow requires KEY');
  console.log('PASS standalone console scripts (8 scripts)');

  console.log('ALL SMOKE CHECKS PASSED!');
} finally {
  server.close();
  await rm(work, { recursive: true, force: true });
}
