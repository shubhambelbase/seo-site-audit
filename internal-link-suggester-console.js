// Internal-Link Suggester — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Finds keyword mentions in page text that are NOT already links,
// and suggests which page to link them to. Edit TARGETS for your site.
(async () => {
  // EDIT THIS: keyword phrase -> page path it should link to
  const TARGETS = {
    'getting started': '/getting-started',
    'documentation': '/docs',
    'pricing': '/pricing',
    'contact us': '/contact',
  };
  const targetEntries = Object.entries(TARGETS);
  if (!targetEntries.length) {
    console.error('Add keyword -> path entries to TARGETS first.');
    return;
  }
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
  const normPath = p => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p) || '/';
  const urls = [...new Set(await loadSitemapUrls())];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Scanning', urls.length, 'pages for unlinked mentions...');
  const suggestions = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        let html = await (await fetch(url)).text();
        // Remove scripts/styles, then remove existing link text so only
        // unlinked mentions remain. Also drop nav/footer/header blocks.
        html = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
                   .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                   .replace(/<(header|footer|nav)[\s\S]*?<\/\1>/gi, ' ')
                   .replace(/<a\s[^>]*>[\s\S]*?<\/a>/gi, ' ');
        const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const lower = text.toLowerCase();
        const currentPath = normPath(new URL(url).pathname);
        for (const [keyword, target] of targetEntries) {
          const kw = keyword.toLowerCase();
          if (!kw || currentPath === normPath(target)) continue; // don't self-link
          let idx = lower.indexOf(kw), count = 0, first = -1;
          while (idx !== -1) { if (first < 0) first = idx; count++; idx = lower.indexOf(kw, idx + kw.length); }
          if (count) suggestions.push({
            page: url, keyword, link_to: origin + target, mentions: count,
            context: '...' + text.slice(Math.max(0, first - 60), first + kw.length + 60).trim() + '...'
          });
        }
      } catch (e) { console.warn('Failed', url, e.message); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  suggestions.sort((a, b) => b.mentions - a.mentions);
  console.table(suggestions.map(({ page, keyword, link_to, mentions }) => ({ page, keyword, link_to, mentions })));
  suggestions.forEach(s => console.log(`\n${s.page}\n  "${s.keyword}" x${s.mentions} -> link to ${s.link_to}\n  ${s.context}`));
  const cols = ['page','keyword','link_to','mentions','context'];
  const csv = [cols.join(','), ...suggestions.map(s =>
    cols.map(c => `"${String(s[c]).replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'internal-link-suggestions.csv'; a.click();
  console.log(`\nDone: ${suggestions.length} link opportunities. CSV downloaded.`);
})();
