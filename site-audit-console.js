// SEO Toolkit — ALL-IN-ONE BROWSER CONSOLE SCRIPT
// Open your site, F12 -> Console, paste this whole file, press Enter.
// One crawl of your sitemap, then runs every check:
//   site audit, broken links, orphans, internal-link suggestions,
//   SERP/social preview, image audit, heading outline, schema inventory,
//   keyword cannibalization. Bundles every CSV + JSON into one ZIP download.
// IndexNow submission is OFF by default (set RUN.indexnow = true + INDEXNOW_KEY).
(async () => {
  const RUN = {
    audit: true,            // titles, meta, canonical, noindex, thin, OG, alt
    links: true,            // broken internal links + orphan pages
    linkSuggestions: true,  // unlinked keyword mentions (edit TARGETS below)
    serpPreview: true,      // Google/social truncation + missing OG
    imageAudit: true,       // size, format, alt, lazy, dimensions
    headings: true,         // H1-H6 structure problems
    schema: true,           // JSON-LD inventory + validity + JSON dump
    cannibalization: true,  // pages targeting same keywords
    indexnow: false,        // submit URLs to IndexNow (needs INDEXNOW_KEY below)
  };
  // Edit for your site: keyword phrase -> page path it should link to
  const TARGETS = {
    // 'getting started': '/getting-started',
    // 'documentation': '/docs',
    // 'pricing': '/pricing',
    // 'contact us': '/contact',
  };
  const INDEXNOW_KEY = ''; // paste key if RUN.indexnow = true
  const INDEXNOW_DRY_RUN = true; // set false to actually send to IndexNow
  const CONCURRENCY = 5;
  const MAX_IMAGE_KB = 200;
  const CANNIBALIZATION_THRESHOLD = 0.45;

  const origin = location.origin;
  const safeHost = location.host.replace(/[^a-zA-Z0-9.-]/g, '-');
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix = `${safeHost}-${stamp}-`;
  const reportFiles = [];
  const addReport = (name, content) => { reportFiles.push({ name, content }); };

  const ASSET_RE = /\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|txt|wasm)$/i;
  const decodeEntities = s => s
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => {
      const cp = parseInt(h, 16);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/&#(\d+);/g, (m, d) => {
      const cp = parseInt(d, 10);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&(apos|#39);/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
  const norm = u => {
    const x = new URL(u); x.hash = ''; x.search = '';
    let p = x.pathname; if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return x.origin + p;
  };
  const normPath = p => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p) || '/';
  const pick = (h, re) => decodeEntities((h.match(re)?.[1] ?? '').replace(/\s+/g, ' ').trim());
  const metaVal = (h, attr, val) =>
    pick(h, new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']*)["']`, 'i')) ||
    pick(h, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+${attr}=["']${val}["']`, 'i'));
  const toCsv = (rows, cols) => [cols.join(','), ...rows.map(r =>
    cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');

  // Minimal store-only ZIP writer (zero dependencies, UTF-8 filenames)
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = bytes => {
    let c = 0xFFFFFFFF;
    for (const b of bytes) c = crcTable[(c ^ b) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };
  function makeZip(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const data = enc.encode(f.content);
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);

      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    }
    const centralSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  async function collect(url, seen = new Set()) {
    if (seen.has(url)) return [];
    seen.add(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Sitemap ${url} -> ${r.status}`);
    const xml = await r.text();
    const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1].trim());
    if (!locs.length) throw new Error(`No <loc> entries found in ${url}`);
    if (xml.includes('<sitemapindex')) {
      let all = [];
      for (const c of locs) all.push(...await collect(c, seen));
      return all;
    }
    return locs;
  }
  async function loadSitemapUrls() {
    for (const candidate of ['/sitemap-index.xml', '/sitemap.xml']) {
      try { return await collect(candidate); } catch {}
    }
    throw new Error('No sitemap found at /sitemap-index.xml or /sitemap.xml');
  }

  const urls = [...new Set((await loadSitemapUrls()).map(norm))];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log(`SEO Toolkit: crawling ${urls.length} pages on ${origin} (one pass, all checks)...`);

  // ---- Single crawl: fetch each page once, extract everything ----
  const pages = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      const t = Date.now();
      const p = { url, issues: [], links: new Set(), schema: [], schemaRaw: [] };
      try {
        const r = await fetch(url);
        const html = await r.text();
        p.status = r.status; p.ms = Date.now() - t; p.html = html;
        if (r.status !== 200) p.issues.push('HTTP ' + r.status);
        if (norm(r.url) !== url) p.issues.push('redirects to ' + r.url);
        p.title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
        p.description = metaVal(html, 'name', 'description');
        p.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
        p.robots = metaVal(html, 'name', 'robots');
        p.ogTitle = metaVal(html, 'property', 'og:title');
        p.ogDesc = metaVal(html, 'property', 'og:description');
        p.ogImage = metaVal(html, 'property', 'og:image');
        p.twCard = metaVal(html, 'name', 'twitter:card');

        const clean = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
                          .replace(/<style[\s\S]*?<\/style>/gi, ' ');
        p.text = clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        p.words = p.text.split(/\s+/).filter(Boolean).length;
        p.headings = [...clean.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)]
          .map(m => ({ level: +m[1], text: decodeEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) }));
        p.h1 = p.headings.filter(h => h.level === 1).length;
        p.h1Text = p.headings.find(h => h.level === 1)?.text || '';
        p.imgTags = [...html.matchAll(/<img\s[^>]*>/gi)].map(m => m[0]);
        p.images = p.imgTags.length;
        p.imagesNoAlt = p.imgTags.filter(tag => !/alt=["'][^"']+["']/i.test(tag)).length;

        for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
          try {
            const j = JSON.parse(m[1]);
            p.schemaRaw.push(j);
            const items = Array.isArray(j) ? j : (j['@graph'] || [j]);
            items.forEach(item => p.schema.push({ ...item, _hasContext: Boolean(item['@context'] || j['@context']) }));
          } catch (e) {
            p.schema.push({ '@type': 'INVALID', _error: e.message, _hasContext: false });
          }
        }
        for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
          try {
            const u = new URL(m[1], url);
            if (u.origin === origin && !ASSET_RE.test(u.pathname)) p.links.add(norm(u.href));
          } catch {}
        }
      } catch (e) {
        p.status = 'ERROR';
        p.ms = Date.now() - t;
        p.issues.push('fetch error: ' + e.message);
      }
      pages.push(p);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  pages.sort((a, b) => a.url.localeCompare(b.url));

  const statusOf = new Map(pages.map(p => [p.url, p.status]));
  const linked = new Set(pages.flatMap(p => [...p.links]));
  const extra = [...linked].filter(u => !statusOf.has(u));
  let j = 0;
  async function checkWorker() {
    while (j < extra.length) {
      const u = extra[j++];
      try { const r = await fetch(u); statusOf.set(u, r.status); await r.text(); }
      catch { statusOf.set(u, 'ERROR'); }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, checkWorker));

  const inbound = new Map(urls.map(u => [u, 0]));
  for (const p of pages) for (const l of p.links)
    if (l !== p.url && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);
  pages.forEach(p => { p.inbound_links = inbound.get(p.url); });

  const schemaLabel = s => Array.isArray(s['@type']) ? s['@type'].join('/') : (s['@type'] || '?');

  // ---- 1) Site audit ----
  if (RUN.audit) {
    for (const p of pages) {
      if (p.html === undefined) continue;
      if (!p.title) p.issues.push('no title');
      else if (p.title.length > 60) p.issues.push(`title long (${p.title.length})`);
      else if (p.title.length < 15) p.issues.push(`title short (${p.title.length})`);
      if (!p.description) p.issues.push('no meta description');
      else if (p.description.length > 160) p.issues.push(`description long (${p.description.length})`);
      else if (p.description.length < 50) p.issues.push(`description short (${p.description.length})`);
      if (!p.canonical) p.issues.push('no canonical');
      else {
        try { if (norm(new URL(p.canonical, p.url).href) !== p.url) p.issues.push('canonical differs'); }
        catch { p.issues.push('invalid canonical'); }
      }
      if (/noindex/i.test(p.robots || '')) p.issues.push('NOINDEX');
      if (p.h1 !== 1) p.issues.push(`H1 count ${p.h1}`);
      if (p.words < 300) p.issues.push(`thin content (${p.words} words)`);
      if (!p.ogTitle) p.issues.push('no og:title');
      if (!p.ogImage) p.issues.push('no og:image');
      if (p.imagesNoAlt) p.issues.push(`${p.imagesNoAlt}/${p.images} images missing alt`);
      if (p.ms > 2000) p.issues.push(`slow (${p.ms}ms)`);
      if (p.schema.some(s => s['@type'] === 'INVALID')) p.issues.push('INVALID JSON-LD schema');
    }
    for (const field of ['title', 'description']) {
      const seen = new Map();
      for (const p of pages) {
        if (!p[field]) continue;
        if (seen.has(p[field])) p.issues.push(`duplicate ${field} (also ${seen.get(p[field])})`);
        else seen.set(p[field], p.url);
      }
    }
    console.log('\n===== SITE AUDIT =====');
    let total = 0;
    for (const p of pages) {
      total += p.issues.length;
      console.log(`${p.issues.length ? '⚠' : '✓'} ${p.url} (${p.ms}ms, ${p.words ?? '?'} words)`);
      p.issues.forEach(x => console.log('    - ' + x));
    }
    console.log(`Audit: ${pages.length} pages, ${total} issues.`);
    addReport('site-audit.csv', toCsv(pages.map(p => ({
      url: p.url, status: p.status, ms: p.ms, words: p.words ?? '', h1: p.h1 ?? '',
      title: p.title ?? '', description: p.description ?? '', canonical: p.canonical ?? '',
      robots: p.robots ?? '', og_image: p.ogImage ?? '', images: p.images ?? '',
      images_no_alt: p.imagesNoAlt ?? '',
      schema_types: p.schema.map(schemaLabel).join('/'),
      inbound_links: p.inbound_links, issues: p.issues.join('; '),
    })), ['url','status','ms','words','h1','title','description','canonical','robots','og_image','images','images_no_alt','schema_types','inbound_links','issues']));
  }

  // ---- 2) Broken links + orphans ----
  if (RUN.links) {
    const broken = [...linked].filter(u => statusOf.get(u) !== 200);
    const orphans = urls.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');
    const notInSitemap = [...linked].filter(u => !urls.includes(u) && statusOf.get(u) === 200);
    console.log(`\n===== LINKS =====\nBroken internal links: ${broken.length}`);
    broken.forEach(b => console.log(`  ${statusOf.get(b)} ${b} <- ${pages.filter(p => p.links.has(b)).map(p => p.url).join(', ')}`));
    console.log(`Orphan pages: ${orphans.length}`); orphans.forEach(o => console.log('  ' + o));
    console.log(`Linked but not in sitemap: ${notInSitemap.length}`); notInSitemap.forEach(o => console.log('  ' + o));
  }

  // ---- 3) Internal-link suggestions ----
  if (RUN.linkSuggestions) {
    const targetEntries = Object.entries(TARGETS);
    if (!targetEntries.length) {
      console.log('\n===== INTERNAL-LINK SUGGESTIONS =====\nSkipped (edit TARGETS at the top of the script to enable).');
    } else {
      const sugg = [];
      for (const p of pages) {
        if (!p.html) continue;
        const text = p.html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<(header|footer|nav)[\s\S]*?<\/\1>/gi, ' ')
          .replace(/<a\s[^>]*>[\s\S]*?<\/a>/gi, ' ')
          .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const lower = text.toLowerCase();
        const currentPath = normPath(new URL(p.url).pathname);
        for (const [keyword, target] of targetEntries) {
          const kw = keyword.toLowerCase();
          if (!kw || currentPath === normPath(target)) continue;
          let idx = lower.indexOf(kw), count = 0, first = -1;
          while (idx !== -1) { if (first < 0) first = idx; count++; idx = lower.indexOf(kw, idx + kw.length); }
          if (count) sugg.push({
            page: p.url, keyword, link_to: origin + target, mentions: count,
            context: '...' + text.slice(Math.max(0, first - 60), first + kw.length + 60).trim() + '...',
          });
        }
      }
      sugg.sort((a, b) => b.mentions - a.mentions);
      console.log(`\n===== INTERNAL-LINK SUGGESTIONS: ${sugg.length} =====`);
      console.table(sugg.map(({ page, keyword, link_to, mentions }) => ({ page, keyword, link_to, mentions })));
      addReport('internal-link-suggestions.csv', toCsv(sugg, ['page','keyword','link_to','mentions','context']));
    }
  }

  // ---- 4) SERP + social preview ----
  if (RUN.serpPreview) {
    const rows = pages.map(p => {
      const issues = [];
      if (!p.title) issues.push('no title');
      else if (p.title.length > 60) issues.push(`title truncates (${p.title.length}/60)`);
      if (!p.description) issues.push('no meta description');
      else if (p.description.length > 160) issues.push(`description truncates (${p.description.length}/160)`);
      if (!p.ogTitle) issues.push('no og:title');
      if (!p.ogDesc) issues.push('no og:description');
      if (!p.ogImage) issues.push('no og:image');
      if (!p.twCard) issues.push('no twitter:card');
      return {
        url: p.url, title: p.title ?? '', title_len: p.title?.length || 0,
        description: p.description ?? '', desc_len: p.description?.length || 0,
        og_title: p.ogTitle ?? '', og_image: p.ogImage ?? '', issues: issues.join('; '),
      };
    });
    console.log(`\n===== SERP / SOCIAL PREVIEW: ${rows.filter(r => r.issues).length} pages with issues =====`);
    rows.filter(r => r.issues).forEach(r => console.log(`  ⚠ ${r.url}\n    ${r.issues}`));
    addReport('serp-preview.csv', toCsv(rows, ['url','title','title_len','description','desc_len','og_title','og_image','issues']));
  }

  // ---- 5) Image audit ----
  if (RUN.imageAudit) {
    const images = new Map();
    for (const p of pages) for (const tag of p.imgTags || []) {
      const src = tag.match(/src=["']([^"']+)["']/i)?.[1];
      if (!src || src.startsWith('data:')) continue;
      let abs;
      try { abs = new URL(src, p.url).href; } catch { continue; }
      const rec = images.get(abs) || { src: abs, pages: new Set(), alt: '', loading: '', width: '', height: '' };
      rec.pages.add(p.url);
      const alt = tag.match(/alt=["']([^"']*)["']/i)?.[1];
      if (alt) rec.alt = alt;
      rec.loading = tag.match(/loading=["']([^"']*)["']/i)?.[1] || rec.loading;
      rec.width = tag.match(/width=["']?(\d+)/i)?.[1] || rec.width;
      rec.height = tag.match(/height=["']?(\d+)/i)?.[1] || rec.height;
      images.set(abs, rec);
    }
    const rows = [...images.values()];
    let k = 0;
    async function sizeWorker() {
      while (k < rows.length) {
        const r = rows[k++];
        r.format = (r.src.split('?')[0].match(/\.(\w+)$/)?.[1] || '?').toLowerCase();
        r.used_on = r.pages.size; delete r.pages;
        try {
          const res = await fetch(r.src);
          r.kb = res.ok ? Math.round((await res.blob()).size / 1024) : '';
        } catch { r.kb = ''; }
        const issues = [];
        if (!r.alt) issues.push('missing alt');
        if (typeof r.kb === 'number' && r.kb > MAX_IMAGE_KB) issues.push(`oversized (${r.kb} KB)`);
        if (['png','jpg','jpeg','gif','bmp'].includes(r.format)) issues.push(`old format .${r.format}`);
        if (!r.loading) issues.push('no loading attr');
        if (!r.width || !r.height) issues.push('no width/height');
        r.issues = issues.join('; ');
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, sizeWorker));
    rows.sort((a, b) => (Number(b.kb) || 0) - (Number(a.kb) || 0));
    const totalKb = rows.reduce((s, r) => s + (typeof r.kb === 'number' ? r.kb : 0), 0);
    console.log(`\n===== IMAGE AUDIT: ${rows.length} images, ${totalKb} KB total =====`);
    console.table(rows.map(({ src, kb, format, used_on, alt, issues }) =>
      ({ src: src.replace(origin, ''), kb, format, used_on, alt: alt || 'MISSING', issues })));
    addReport('image-audit.csv', toCsv(rows, ['src','kb','format','used_on','alt','loading','width','height','issues']));
  }

  // ---- 6) Heading outline ----
  if (RUN.headings) {
    const rows = [];
    console.log('\n===== HEADING OUTLINE =====');
    for (const p of pages) {
      if (p.html === undefined) continue;
      const issues = [];
      let prev = 0;
      for (const h of p.headings || []) {
        if (prev && h.level > prev + 1) issues.push(`skips H${prev} -> H${h.level}`);
        if (!h.text) issues.push(`empty H${h.level}`);
        if (h.text.length > 100) issues.push(`very long H${h.level}`);
        prev = h.level;
      }
      if (p.h1 !== 1) issues.push(`H1 count ${p.h1}`);
      rows.push({ url: p.url, h1: p.h1Text, headings: p.headings?.length || 0, issues: issues.join('; ') });
      if (issues.length) console.log(`  ⚠ ${p.url}: ${issues.join('; ')}`);
    }
    console.log(`Heading issues on ${rows.filter(r => r.issues).length} pages.`);
    addReport('heading-outline.csv', toCsv(rows, ['url','h1','headings','issues']));
  }

  // ---- 7) Schema inventory ----
  if (RUN.schema) {
    const rows = [], dump = {};
    for (const p of pages) {
      if (!p.schema.length) {
        rows.push({ url: p.url, type: 'NONE', name: '', valid: '', issues: 'no structured data' });
        continue;
      }
      if (p.schemaRaw.length) dump[p.url] = p.schemaRaw;
      for (const s of p.schema) {
        const issues = [];
        if (s._error) issues.push('JSON parse error: ' + s._error);
        else {
          if (!s['@type']) issues.push('missing @type');
          if (!s._hasContext) issues.push('missing @context');
        }
        rows.push({
          url: p.url, type: schemaLabel(s),
          name: s.name || s.headline || '',
          valid: s['@type'] === 'INVALID' ? 'no' : 'yes',
          issues: issues.join('; '),
        });
      }
    }
    const byType = {};
    rows.forEach(r => byType[r.type] = (byType[r.type] || 0) + 1);
    console.log('\n===== SCHEMA =====\nTypes found:', byType);
    addReport('schema-report.csv', toCsv(rows, ['url','type','name','valid','issues']));
    addReport('schema-dump.json', JSON.stringify(dump, null, 2));
  }

  // ---- 8) Keyword cannibalization ----
  if (RUN.cannibalization) {
    const STOP = new Set('the a an and or of to in for on with your you free online how what is are vs'.split(' '));
    const tokens = s => new Set((s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));
    const withWords = pages.map(p => ({ ...p, wordsSet: tokens((p.title || '') + ' ' + (p.h1Text || '')) }));
    const pairs = [];
    for (let a = 0; a < withWords.length; a++) for (let b = a + 1; b < withWords.length; b++) {
      const A = withWords[a].wordsSet, B = withWords[b].wordsSet;
      if (!A.size || !B.size) continue;
      const shared = [...A].filter(w => B.has(w));
      const sim = shared.length / new Set([...A, ...B]).size;
      if (sim >= CANNIBALIZATION_THRESHOLD) pairs.push({
        similarity: Math.round(sim * 100) + '%',
        page_a: withWords[a].url, title_a: withWords[a].title ?? '',
        page_b: withWords[b].url, title_b: withWords[b].title ?? '',
        shared_keywords: shared.join(' '),
      });
    }
    pairs.sort((x, y) => parseInt(y.similarity) - parseInt(x.similarity));
    console.log(`\n===== CANNIBALIZATION: ${pairs.length} competing pairs =====`);
    pairs.forEach(p => console.log(`  ${p.similarity} shared: ${p.shared_keywords}\n    A: ${p.page_a}\n    B: ${p.page_b}`));
    addReport('cannibalization.csv', toCsv(pairs, ['similarity','page_a','title_a','page_b','title_b','shared_keywords']));
  }

  // ---- 9) IndexNow (opt-in) ----
  if (RUN.indexnow) {
    if (!INDEXNOW_KEY) console.error('IndexNow: set INDEXNOW_KEY first.');
    else {
      const host = location.host;
      const payload = {
        host,
        key: INDEXNOW_KEY,
        keyLocation: `${location.protocol === 'https:' ? origin : 'https://' + host}/${INDEXNOW_KEY}.txt`,
        urlList: urls.slice(0, 10000),
      };
      if (INDEXNOW_DRY_RUN) {
        console.log('\nIndexNow DRY RUN — nothing submitted:', payload);
      } else {
        const keyCheck = await fetch(payload.keyLocation);
        if (!keyCheck.ok) {
          console.error('IndexNow: key file not reachable:', keyCheck.status, payload.keyLocation);
        } else {
          const res = await fetch('https://api.indexnow.org/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify(payload),
          });
          console.log(`\nIndexNow: submitted ${urls.length} URLs, response ${res.status}`);
        }
      }
    }
  }

  if (!reportFiles.length) {
    console.log('\nSEO Toolkit done. No report files generated (enable checks in RUN).');
    return;
  }
  const zipBlob = makeZip(reportFiles);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zipBlob);
  a.download = `${prefix}seo-reports.zip`;
  a.click();
  console.log(`\nSEO Toolkit done. ${reportFiles.length} reports downloaded as ${prefix}seo-reports.zip`);
})();
