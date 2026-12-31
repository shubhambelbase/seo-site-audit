// Heading Outline Checker — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Prints the H1-H6 outline of every sitemap page and flags structural
// problems: missing/multiple H1, skipped levels (H2 -> H4), empty headings,
// headings that are too long. Downloads CSV.
(async () => {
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

  const urls = [...new Set(await loadSitemapUrls())];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Checking headings on', urls.length, 'pages...');
  const rows = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        const html = (await (await fetch(url)).text())
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ');
        const heads = [...html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)]
          .map(m => ({ level: +m[1], text: decodeEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) }));
        const issues = [];
        const h1s = heads.filter(h => h.level === 1);
        if (!h1s.length) issues.push('no H1');
        if (h1s.length > 1) issues.push(`${h1s.length} H1s`);
        let prev = 0;
        for (const h of heads) {
          if (prev && h.level > prev + 1) issues.push(`skips H${prev} -> H${h.level} ("${h.text.slice(0, 40)}")`);
          if (!h.text) issues.push(`empty H${h.level}`);
          if (h.text.length > 100) issues.push(`very long H${h.level} (${h.text.length} chars)`);
          prev = h.level;
        }
        rows.push({ url, h1: h1s[0]?.text || '', headings: heads.length,
          outline: heads.map(h => '  '.repeat(h.level - 1) + 'H' + h.level + ' ' + h.text).join('\n'),
          issues: issues.join('; ') });
      } catch (e) { rows.push({ url, issues: 'fetch error: ' + e.message, outline: '' }); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  rows.sort((a, b) => a.url.localeCompare(b.url));
  for (const r of rows) {
    console.log(`\n${r.issues ? '⚠' : '✓'} ${r.url} (${r.headings ?? 0} headings)`);
    if (r.outline) console.log(r.outline);
    if (r.issues) console.log('  Issues: ' + r.issues);
  }
  const cols = ['url','h1','headings','issues'];
  const csv = [cols.join(','), ...rows.map(r =>
    cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'heading-outline.csv'; a.click();
  console.log(`\nDone: ${rows.length} pages, ${rows.filter(r => r.issues).length} with heading issues. CSV downloaded.`);
})();
