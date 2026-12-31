// Site Audit — ALL-IN-ONE BROWSER CONSOLE SEO SUITE
// Open your site, press F12 -> Console, paste this whole file, press Enter.
// Runs in a single pass over your sitemap:
//   - Core page audit: status, redirects, speed, title/description, canonical,
//     noindex, H1 count, thin content, Open Graph + Twitter tags, JSON-LD, alt text
//   - SERP + social snippet truncation checks
//   - Heading outline checker (H1-H6 skipped levels, empty/very long headings)
//   - Schema extractor & site-wide type summary (optional JSON dump)
//   - Image audit (unique assets, file size, legacy format, loading, dimensions)
//   - Keyword cannibalization finder (title + H1 overlap across pages)
//   - Broken internal links (with source pages), orphans, unlisted linked pages
//   - Optional internal-link suggester (set CONFIG.LINK_TARGETS)
//   - Optional IndexNow submitter (set CONFIG.INDEXNOW_KEY; dry-run by default)
// Downloads site-audit.csv at the end.
(async () => {
  const CONFIG = {
    CONCURRENCY: 5,
    MAX_IMAGE_KB: 200,
    CANNIBALIZATION_THRESHOLD: 0.45,
    CHECK_IMAGE_SIZES: true,     // fetch each unique image once to check KB size
    DOWNLOAD_SCHEMA_JSON: false, // set true to also download schema-dump.json
    // Optional: keyword phrase -> target path for unlinked internal-link suggestions
    LINK_TARGETS: {
      // 'getting started': '/getting-started',
      // 'pricing': '/pricing',
    },
    // Optional: IndexNow submission (Bing/Yandex/Seznam/Naver; Google ignores IndexNow)
    INDEXNOW_KEY: '',
    INDEXNOW_DRY_RUN: true,
  };

  const origin = location.origin;
  const STOP = new Set('the a an and or of to in for on with your you free online how what is are vs'.split(' '));
  const ASSET_RE = /\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|txt|wasm)$/i;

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
  const tokens = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));
  const downloadFile = (name, content, type, delayMs = 0) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    if (delayMs > 0) setTimeout(() => a.click(), delayMs);
    else a.click();
  };

  const urls = [...new Set((await loadSitemapUrls()).map(norm))];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Auditing', urls.length, 'pages on', origin, '(all-in-one suite)...');

  const pages = [];
  const imageMap = new Map();
  const schemaDump = {};
  const schemaTypeCounts = {};
  const linkSuggestions = [];
  const targetEntries = Object.entries(CONFIG.LINK_TARGETS);

  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      const t = Date.now();
      const p = {
        url, issues: [], headingIssues: [], schemaIssues: [], schemaTypes: [],
        imageUrls: [], links: new Set(), kwTokens: new Set(),
      };
      try {
        const r = await fetch(url);
        const html = await r.text();
        p.status = r.status;
        p.ms = Date.now() - t;
        if (r.status !== 200) p.issues.push('HTTP ' + r.status);
        if (norm(r.url) !== url) p.issues.push('redirects to ' + r.url);

        // Core metadata & SERP/social tags
        p.title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
        p.description = metaVal(html, 'name', 'description');
        p.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
        p.robots = metaVal(html, 'name', 'robots');
        p.ogTitle = metaVal(html, 'property', 'og:title');
        p.ogDesc = metaVal(html, 'property', 'og:description');
        p.ogImage = metaVal(html, 'property', 'og:image');
        p.twCard = metaVal(html, 'name', 'twitter:card');

        const cleaned = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ');
        p.words = cleaned.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

        // Heading outline (H1-H6)
        const heads = [...cleaned.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)]
          .map(m => ({ level: +m[1], text: decodeEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) }));
        const h1s = heads.filter(h => h.level === 1);
        p.h1 = h1s.length;
        p.h1Text = h1s[0]?.text || '';
        let prevLevel = 0;
        for (const h of heads) {
          if (prevLevel && h.level > prevLevel + 1)
            p.headingIssues.push(`skips H${prevLevel} -> H${h.level} ("${h.text.slice(0, 40)}")`);
          if (!h.text) p.headingIssues.push(`empty H${h.level}`);
          if (h.text.length > 100) p.headingIssues.push(`very long H${h.level} (${h.text.length} chars)`);
          prevLevel = h.level;
        }
        p.kwTokens = tokens(p.title + ' ' + p.h1Text);

        // Images (per-page alt + site-wide unique image registry)
        const imgs = [...html.matchAll(/<img\s[^>]*>/gi)].map(m => m[0]);
        p.images = imgs.length;
        p.imagesNoAlt = imgs.filter(tag => !/alt=["'][^"']+["']/i.test(tag)).length;
        for (const tag of imgs) {
          const src = tag.match(/src=["']([^"']+)["']/i)?.[1];
          if (!src || src.startsWith('data:')) continue;
          let abs;
          try { abs = new URL(src, url).href; } catch { continue; }
          p.imageUrls.push(abs);
          const rec = imageMap.get(abs) || { src: abs, pages: new Set(), alt: '', loading: '', width: '', height: '', issues: [] };
          rec.pages.add(url);
          const alt = tag.match(/alt=["']([^"']*)["']/i)?.[1];
          if (alt) rec.alt = alt;
          rec.loading = tag.match(/loading=["']([^"']*)["']/i)?.[1] || rec.loading;
          rec.width = tag.match(/width=["']?(\d+)/i)?.[1] || rec.width;
          rec.height = tag.match(/height=["']?(\d+)/i)?.[1] || rec.height;
          imageMap.set(abs, rec);
        }

        // JSON-LD schema extraction & validation
        const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
        if (!blocks.length) {
          p.schemaIssues.push('no structured data');
          schemaTypeCounts.NONE = (schemaTypeCounts.NONE || 0) + 1;
        } else {
          schemaDump[url] = [];
          for (const m of blocks) {
            try {
              const j = JSON.parse(m[1]);
              schemaDump[url].push(j);
              const items = Array.isArray(j) ? j : (j['@graph'] || [j]);
              for (const item of items) {
                const rawType = item['@type'];
                const label = Array.isArray(rawType) ? rawType.join('/') : (rawType || '?');
                if (rawType) p.schemaTypes.push(label);
                else p.schemaIssues.push('missing @type');
                if (!item['@context'] && !j['@context']) p.schemaIssues.push(`${label}: missing @context`);
                schemaTypeCounts[label] = (schemaTypeCounts[label] || 0) + 1;
              }
            } catch (e) {
              p.issues.push('INVALID JSON-LD schema');
              p.schemaIssues.push('JSON parse error: ' + e.message);
              schemaTypeCounts.INVALID = (schemaTypeCounts.INVALID || 0) + 1;
            }
          }
        }

        // Internal links
        for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
          try {
            const u = new URL(m[1], url);
            if (u.origin === origin && !ASSET_RE.test(u.pathname)) p.links.add(norm(u.href));
          } catch {}
        }

        // Optional unlinked internal-link suggestions
        if (targetEntries.length) {
          const bodyText = cleaned
            .replace(/<(header|footer|nav)[\s\S]*?<\/\1>/gi, ' ')
            .replace(/<a\s[^>]*>[\s\S]*?<\/a>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ');
          const lower = bodyText.toLowerCase();
          const currentPath = normPath(new URL(url).pathname);
          for (const [keyword, target] of targetEntries) {
            const kw = keyword.toLowerCase();
            if (!kw || currentPath === normPath(target)) continue;
            let idx = lower.indexOf(kw), count = 0, first = -1;
            while (idx !== -1) {
              if (first < 0) first = idx;
              count++;
              idx = lower.indexOf(kw, idx + kw.length);
            }
            if (count) linkSuggestions.push({
              page: url, keyword, link_to: origin + target, mentions: count,
              context: '...' + bodyText.slice(Math.max(0, first - 60), first + kw.length + 60).trim() + '...',
            });
          }
        }

        // Page-level issue checks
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
        if (p.h1 !== 1) p.issues.push('H1 count ' + p.h1);
        if (p.words < 300) p.issues.push(`thin content (${p.words} words)`);
        if (!p.ogTitle) p.issues.push('no og:title');
        if (!p.ogDesc) p.issues.push('no og:description');
        if (!p.ogImage) p.issues.push('no og:image');
        if (!p.twCard) p.issues.push('no twitter:card');
        if (p.imagesNoAlt) p.issues.push(`${p.imagesNoAlt}/${p.images} images missing alt`);
        if (p.ms > 2000) p.issues.push(`slow (${p.ms}ms)`);
      } catch (e) {
        p.status = 'ERROR';
        p.ms = Date.now() - t;
        p.issues.push('fetch error: ' + e.message);
      }
      pages.push(p);
    }
  }
  await Promise.all(Array.from({ length: CONFIG.CONCURRENCY }, worker));

  // Duplicate titles and descriptions
  for (const field of ['title', 'description']) {
    const seen = new Map();
    for (const p of pages) {
      if (!p[field]) continue;
      if (seen.has(p[field])) p.issues.push(`duplicate ${field} (also ${seen.get(p[field])})`);
      else seen.set(p[field], p.url);
    }
  }

  // Unique image audit (size, format, lazy loading, dimensions, alt)
  const imageRows = [...imageMap.values()];
  let imgIdx = 0;
  async function imageWorker() {
    while (imgIdx < imageRows.length) {
      const rec = imageRows[imgIdx++];
      rec.format = (rec.src.split('?')[0].match(/\.(\w+)$/)?.[1] || '?').toLowerCase();
      rec.used_on = rec.pages.size;
      rec.kb = '';
      if (CONFIG.CHECK_IMAGE_SIZES) {
        try {
          const res = await fetch(rec.src);
          if (res.ok) rec.kb = Math.round((await res.blob()).size / 1024);
        } catch {}
      }
      if (!rec.alt) rec.issues.push('missing alt');
      if (typeof rec.kb === 'number' && rec.kb > CONFIG.MAX_IMAGE_KB)
        rec.issues.push(`oversized (${rec.kb} KB > ${CONFIG.MAX_IMAGE_KB})`);
      if (['png', 'jpg', 'jpeg', 'gif', 'bmp'].includes(rec.format))
        rec.issues.push(`old format .${rec.format}`);
      if (!rec.loading) rec.issues.push('no loading attr');
      if (!rec.width || !rec.height) rec.issues.push('no width/height');
    }
  }
  await Promise.all(Array.from({ length: CONFIG.CONCURRENCY }, imageWorker));
  const totalImgKb = imageRows.reduce((s, r) => s + (typeof r.kb === 'number' ? r.kb : 0), 0);
  const flaggedImages = imageRows.filter(r => r.issues.length).sort((a, b) => (Number(b.kb) || 0) - (Number(a.kb) || 0));

  // Extra internal links not in sitemap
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
  await Promise.all(Array.from({ length: CONFIG.CONCURRENCY }, checkWorker));

  // Inbound links, broken links, orphans, and linked-but-not-in-sitemap
  const inbound = new Map(urls.map(u => [u, 0]));
  for (const p of pages) for (const l of p.links)
    if (l !== p.url && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);
  const broken = [...linked].filter(u => statusOf.get(u) !== 200);
  const orphans = urls.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');
  const notInSitemap = [...linked].filter(u => !urls.includes(u) && statusOf.get(u) === 200);

  // Keyword cannibalization (title + H1 Jaccard similarity)
  const cannibalPairs = [];
  for (let a = 0; a < pages.length; a++) {
    for (let b = a + 1; b < pages.length; b++) {
      const A = pages[a].kwTokens, B = pages[b].kwTokens;
      if (!A.size || !B.size) continue;
      const shared = [...A].filter(w => B.has(w));
      const sim = shared.length / new Set([...A, ...B]).size;
      if (sim >= CONFIG.CANNIBALIZATION_THRESHOLD) cannibalPairs.push({
        similarity: Math.round(sim * 100) + '%',
        page_a: pages[a].url, page_b: pages[b].url,
        shared_keywords: shared.join(' '),
      });
    }
  }
  cannibalPairs.sort((x, y) => parseInt(y.similarity) - parseInt(x.similarity));

  // Report
  pages.sort((a, b) => a.url.localeCompare(b.url));
  let totalIssues = 0;
  for (const p of pages) {
    totalIssues += p.issues.length;
    console.log(`${p.issues.length ? '⚠' : '✓'} ${p.url} (${p.ms}ms, ${p.words ?? '?'} words, schema: ${p.schemaTypes.join('/') || 'none'})`);
    p.issues.forEach(x => console.log('    - ' + x));
  }

  const headingIssuePages = pages.filter(p => p.headingIssues.length);
  console.log(`\n=== HEADING ISSUES: ${headingIssuePages.length} pages ===`);
  headingIssuePages.forEach(p => console.log(' ', p.url, '->', p.headingIssues.join('; ')));

  console.log('\n=== SCHEMA SUMMARY ===', schemaTypeCounts);
  const schemaIssuePages = pages.filter(p => p.schemaIssues.length);
  if (schemaIssuePages.length) {
    console.log(`  Pages with schema issues (${schemaIssuePages.length}):`);
    schemaIssuePages.forEach(p => console.log('   ', p.url, '->', p.schemaIssues.join('; ')));
  }

  console.log(`\n=== IMAGE AUDIT: ${imageRows.length} unique images, ${totalImgKb} KB total, ${flaggedImages.length} flagged ===`);
  flaggedImages.slice(0, 15).forEach(r =>
    console.log(`  ${r.kb !== '' ? r.kb + ' KB' : '? KB'} ${r.src.replace(origin, '')} (${r.used_on}p) -> ${r.issues.join('; ')}`));

  console.log(`\n=== KEYWORD CANNIBALIZATION: ${cannibalPairs.length} pairs ===`);
  cannibalPairs.forEach(c => console.log(`  ${c.similarity} ${c.page_a} <-> ${c.page_b} (shared: ${c.shared_keywords})`));

  console.log(`\n=== BROKEN INTERNAL LINKS: ${broken.length} ===`);
  broken.forEach(b => console.log(' ', statusOf.get(b), b, '<-', pages.filter(p => p.links.has(b)).map(p => p.url).join(', ')));
  console.log(`=== ORPHAN PAGES: ${orphans.length} ===`);
  orphans.forEach(o => console.log(' ', o));
  console.log(`=== LINKED BUT NOT IN SITEMAP: ${notInSitemap.length} ===`);
  notInSitemap.forEach(o => console.log(' ', o));
  console.log('=== LOWEST INBOUND LINKS ===');
  [...inbound].sort((a, b) => a[1] - b[1]).slice(0, 10).forEach(([u, n]) => console.log(' ', n, u));

  if (targetEntries.length) {
    linkSuggestions.sort((a, b) => b.mentions - a.mentions);
    console.log(`\n=== INTERNAL LINK SUGGESTIONS: ${linkSuggestions.length} ===`);
    linkSuggestions.forEach(s => console.log(`  ${s.page}: "${s.keyword}" x${s.mentions} -> ${s.link_to}`));
  } else {
    console.log('\nTip: Set CONFIG.LINK_TARGETS to also detect unlinked internal-link opportunities.');
  }

  console.log(`\nSUMMARY: ${pages.length} pages, ${totalIssues} page issues, ${headingIssuePages.length} heading-issue pages, ${flaggedImages.length} flagged images, ${cannibalPairs.length} competing pairs, ${broken.length} broken links, ${orphans.length} orphans, ${notInSitemap.length} unlisted linked pages.`);

  // CSV export (original 15 columns preserved, plus 6 extra merged columns)
  const cols = [
    'url', 'status', 'ms', 'words', 'h1', 'title', 'description', 'canonical', 'robots',
    'og_image', 'images', 'images_no_alt', 'schema_types', 'inbound_links', 'issues',
    'og_title', 'og_description', 'twitter_card', 'heading_issues', 'schema_issues', 'image_issues',
  ];
  const csv = [cols.join(','), ...pages.map(p => {
    const pageImgIssues = [...new Set(p.imageUrls.flatMap(u => imageMap.get(u)?.issues || []))];
    return [
      p.url, p.status, p.ms, p.words ?? '', p.h1 ?? '', p.title ?? '', p.description ?? '',
      p.canonical ?? '', p.robots ?? '', p.ogImage ?? '', p.images ?? '', p.imagesNoAlt ?? '',
      p.schemaTypes.join('/'), inbound.get(p.url), p.issues.join('; '),
      p.ogTitle ?? '', p.ogDesc ?? '', p.twCard ?? '', p.headingIssues.join('; '),
      p.schemaIssues.join('; '), pageImgIssues.join('; '),
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  })].join('\n');
  downloadFile('site-audit.csv', csv, 'text/csv');
  console.log('CSV downloaded: site-audit.csv');
  if (CONFIG.DOWNLOAD_SCHEMA_JSON) {
    downloadFile('schema-dump.json', JSON.stringify(schemaDump, null, 2), 'application/json', 200);
    console.log('JSON downloaded: schema-dump.json');
  }

  // Optional IndexNow submitter
  if (CONFIG.INDEXNOW_KEY) {
    const host = location.host;
    const payload = {
      host,
      key: CONFIG.INDEXNOW_KEY,
      keyLocation: `${location.protocol === 'https:' ? origin : 'https://' + host}/${CONFIG.INDEXNOW_KEY}.txt`,
      urlList: urls.slice(0, 10000),
    };
    if (CONFIG.INDEXNOW_DRY_RUN) {
      console.log('IndexNow DRY RUN — nothing submitted:', payload);
    } else {
      const keyCheck = await fetch(payload.keyLocation);
      if (!keyCheck.ok) {
        console.error('IndexNow key file not reachable:', keyCheck.status, payload.keyLocation);
      } else {
        const res = await fetch('https://api.indexnow.org/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(payload),
        });
        console.log('IndexNow response:', res.status,
          res.status === 200 ? 'OK — URLs received' :
          res.status === 202 ? 'Accepted — key validation pending' :
          res.status === 403 ? 'Forbidden — key invalid or key file mismatch' :
          res.status === 422 ? 'Unprocessable — URLs do not belong to host / key mismatch' :
          res.status === 429 ? 'Too many requests — slow down' : await res.text());
      }
    }
  }
})();
