// Schema Extractor — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Extracts every JSON-LD structured-data block from every sitemap page:
// type, key fields, validity. Flags invalid JSON and pages with no schema.
// Downloads CSV + full JSON dump.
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
  const urls = [...new Set(await loadSitemapUrls())];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Extracting schema from', urls.length, 'pages...');
  const rows = [], dump = {};
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        const html = await (await fetch(url)).text();
        const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
        if (!blocks.length) { rows.push({ url, type: 'NONE', name: '', valid: '', issues: 'no structured data' }); continue; }
        dump[url] = [];
        for (const b of blocks) {
          try {
            const j = JSON.parse(b[1]);
            dump[url].push(j);
            const items = Array.isArray(j) ? j : (j['@graph'] || [j]);
            for (const item of items) {
              const issues = [];
              const rawType = item['@type'];
              const typeLabel = Array.isArray(rawType) ? rawType.join('/') : (rawType || '?');
              if (!rawType) issues.push('missing @type');
              if (!item['@context'] && !j['@context']) issues.push('missing @context');
              rows.push({ url, type: typeLabel,
                name: item.name || item.headline || '',
                valid: 'yes', issues: issues.join('; ') });
            }
          } catch (e) {
            rows.push({ url, type: 'INVALID', name: '', valid: 'no', issues: 'JSON parse error: ' + e.message });
          }
        }
      } catch (e) { rows.push({ url, type: 'ERROR', name: '', valid: '', issues: e.message }); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  rows.sort((a, b) => a.url.localeCompare(b.url));
  console.table(rows);
  const byType = {};
  rows.forEach(r => byType[r.type] = (byType[r.type] || 0) + 1);
  console.log('Schema types found:', byType);
  const cols = ['url','type','name','valid','issues'];
  const csv = [cols.join(','), ...rows.map(r =>
    cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  for (const [idx, [name, content, type]] of [
    ['schema-report.csv', csv, 'text/csv'],
    ['schema-dump.json', JSON.stringify(dump, null, 2), 'application/json']].entries()) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    setTimeout(() => a.click(), idx * 200);
  }
  console.log(`\nDone: ${rows.length} schema items across ${urls.length} pages. CSV + JSON downloaded.`);
})();
