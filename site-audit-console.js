// Site Audit — BROWSER CONSOLE version
// Open your site, press F12 -> Console, paste this whole file, press Enter.
// Audits every sitemap page: status, speed, title/description, canonical,
// noindex, H1, thin content, OG tags, schema validity, image alt,
// broken internal links, orphans. Downloads site-audit.csv at the end.
(async () => {
  const origin = location.origin;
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

  const urls = [...new Set((await loadSitemapUrls()).map(norm))];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Auditing', urls.length, 'pages on', origin);

  const pages = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      const t = Date.now();
      const p = { url, issues: [] };
      try {
        const r = await fetch(url);
        const html = await r.text();
        p.status = r.status; p.ms = Date.now() - t;
        if (r.status !== 200) p.issues.push('HTTP ' + r.status);
        if (norm(r.url) !== url) p.issues.push('redirects to ' + r.url);
        p.title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
        p.description = metaVal(html, 'name', 'description');
        p.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
        p.robots = metaVal(html, 'name', 'robots');
        p.h1 = (html.match(/<h1[\s>]/gi) || []).length;
        p.ogTitle = metaVal(html, 'property', 'og:title');
        p.ogImage = metaVal(html, 'property', 'og:image');
        p.words = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
        const imgs = [...html.matchAll(/<img\s[^>]*>/gi)].map(m => m[0]);
        p.images = imgs.length;
        p.imagesNoAlt = imgs.filter(t => !/alt=["'][^"']+["']/i.test(t)).length;
        p.schemaTypes = [];
        for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
          try { const j = JSON.parse(m[1]);
            (Array.isArray(j) ? j : (j['@graph'] || [j]))
              .forEach(x => x['@type'] && p.schemaTypes.push(x['@type']));
          } catch { p.issues.push('INVALID JSON-LD schema'); }
        }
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
        if (p.h1 !== 1) p.issues.push('H1 count ' + p.h1);
        if (p.words < 300) p.issues.push(`thin content (${p.words} words)`);
        if (!p.ogTitle) p.issues.push('no og:title');
        if (!p.ogImage) p.issues.push('no og:image');
        if (p.imagesNoAlt) p.issues.push(`${p.imagesNoAlt}/${p.images} images missing alt`);
        if (p.ms > 2000) p.issues.push(`slow (${p.ms}ms)`);
      } catch (e) {
        p.status = 'ERROR'; p.ms = Date.now() - t;
        p.issues.push('fetch error: ' + e.message); p.links = new Set();
      }
      pages.push(p);
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));

  for (const field of ['title', 'description']) {
    const seen = new Map();
    for (const p of pages) {
      if (!p[field]) continue;
      if (seen.has(p[field])) p.issues.push(`duplicate ${field} (also ${seen.get(p[field])})`);
      else seen.set(p[field], p.url);
    }
  }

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
  await Promise.all(Array.from({ length: 5 }, checkWorker));

  const inbound = new Map(urls.map(u => [u, 0]));
  for (const p of pages) for (const l of p.links)
    if (l !== p.url && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);
  const broken = [...linked].filter(u => statusOf.get(u) !== 200);
  const orphans = urls.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');

  pages.sort((a, b) => a.url.localeCompare(b.url));
  let total = 0;
  for (const p of pages) {
    total += p.issues.length;
    console.log(`${p.issues.length ? '⚠' : '✓'} ${p.url} (${p.ms}ms, ${p.words ?? '?'} words, schema: ${p.schemaTypes?.join('/') || 'none'})`);
    p.issues.forEach(x => console.log('    - ' + x));
  }
  console.log(`\n=== BROKEN INTERNAL LINKS: ${broken.length} ===`);
  broken.forEach(b => console.log(' ', statusOf.get(b), b, '<-', pages.filter(p => p.links.has(b)).map(p => p.url).join(', ')));
  console.log(`=== ORPHAN PAGES: ${orphans.length} ===`);
  orphans.forEach(o => console.log(' ', o));
  console.log(`\nSUMMARY: ${pages.length} pages, ${total} page issues, ${broken.length} broken links, ${orphans.length} orphans.`);

  const cols = ['url','status','ms','words','h1','title','description','canonical','robots','og_image','images','images_no_alt','schema_types','inbound_links','issues'];
  const csv = [cols.join(','), ...pages.map(p => [
    p.url, p.status, p.ms, p.words ?? '', p.h1 ?? '', p.title ?? '', p.description ?? '',
    p.canonical ?? '', p.robots ?? '', p.ogImage ?? '', p.images ?? '', p.imagesNoAlt ?? '',
    (p.schemaTypes || []).join('/'), inbound.get(p.url), p.issues.join('; ')
  ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'site-audit.csv';
  a.click();
  console.log('CSV downloaded: site-audit.csv');
})();
