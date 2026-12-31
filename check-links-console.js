// Broken-link + orphan checker — BROWSER CONSOLE version
// Open your site (e.g. shuddhatype.space), F12 -> Console, paste all, Enter.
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
  const norm = u => { const x = new URL(u); x.hash = ''; x.search = '';
    let p = x.pathname; if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return x.origin + p; };

  const sitemap = [...new Set((await loadSitemapUrls()).map(norm))];
  if (!sitemap.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Sitemap:', sitemap.length, 'pages. Crawling...');

  const out = new Map(), status = new Map();
  let i = 0;
  async function crawl() {
    while (i < sitemap.length) {
      const page = sitemap[i++];
      try {
        const r = await fetch(page);
        status.set(page, r.status);
        const html = await r.text();
        const links = new Set();
        for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
          try {
            const u = new URL(m[1], page);
            if (u.origin === origin && !/\.(png|jpe?g|gif|svg|webp|ico|css|js|zip|pdf|xml|txt|wasm)$/i.test(u.pathname))
              links.add(norm(u.href));
          } catch {}
        }
        out.set(page, links);
      } catch (e) { status.set(page, 'ERROR'); out.set(page, new Set()); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, crawl));

  const linked = new Set([...out.values()].flatMap(s => [...s]));
  const toCheck = [...linked].filter(u => !status.has(u));
  let j = 0;
  async function check() {
    while (j < toCheck.length) {
      const url = toCheck[j++];
      try { const r = await fetch(url); status.set(url, r.status); await r.text(); }
      catch { status.set(url, 'ERROR'); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, check));

  const inbound = new Map(sitemap.map(u => [u, 0]));
  for (const [page, links] of out)
    for (const l of links) if (l !== page && inbound.has(l)) inbound.set(l, inbound.get(l) + 1);

  const broken = [...linked].filter(u => status.get(u) !== 200);
  const orphans = sitemap.filter(u => inbound.get(u) === 0 && u !== origin && u !== origin + '/');
  const notInSitemap = [...linked].filter(u => !sitemap.includes(u) && status.get(u) === 200);

  console.log(`\n=== BROKEN INTERNAL LINKS: ${broken.length} ===`);
  broken.forEach(b => console.log(status.get(b), b, '\n  linked from:',
    [...out].filter(([, s]) => s.has(b)).map(([p]) => p).join(', ')));
  console.log(`\n=== ORPHAN PAGES: ${orphans.length} ===`);
  orphans.forEach(o => console.log(' ', o));
  console.log(`\n=== LINKED BUT NOT IN SITEMAP: ${notInSitemap.length} ===`);
  notInSitemap.forEach(o => console.log(' ', o));
  console.log('\n=== LOWEST INBOUND LINKS ===');
  [...inbound].sort((a, b) => a[1] - b[1]).slice(0, 10)
    .forEach(([u, n]) => console.log(' ', n, u));
  console.log(`\nDone. ${sitemap.length} sitemap pages, ${linked.size} internal URLs linked.`);
})();
