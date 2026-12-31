// SERP + Social Preview Checker — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Shows how every sitemap page appears in Google results and social shares,
// flagging truncation and missing Open Graph tags. Downloads CSV.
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
  const pick = (h, re) => decodeEntities((h.match(re)?.[1] ?? '').replace(/\s+/g, ' ').trim());
  const metaVal = (h, attr, val) =>
    pick(h, new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']*)["']`, 'i')) ||
    pick(h, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+${attr}=["']${val}["']`, 'i'));

  const urls = [...new Set(await loadSitemapUrls())];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Previewing', urls.length, 'pages...');
  const rows = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        const html = await (await fetch(url)).text();
        const title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
        const desc = metaVal(html, 'name', 'description');
        const ogTitle = metaVal(html, 'property', 'og:title');
        const ogDesc = metaVal(html, 'property', 'og:description');
        const ogImage = metaVal(html, 'property', 'og:image');
        const twCard = metaVal(html, 'name', 'twitter:card');
        const issues = [];
        if (!title) issues.push('no title');
        else if (title.length > 60) issues.push(`title truncates in Google (${title.length}/60)`);
        if (!desc) issues.push('no meta description (Google will invent one)');
        else if (desc.length > 160) issues.push(`description truncates (${desc.length}/160)`);
        else if (desc.length < 70) issues.push(`description short (${desc.length})`);
        if (!ogTitle) issues.push('no og:title');
        if (!ogDesc) issues.push('no og:description');
        if (!ogImage) issues.push('no og:image (blank social share)');
        if (!twCard) issues.push('no twitter:card');
        rows.push({ url, title, title_len: title.length, description: desc, desc_len: desc.length,
          google_preview: (title.slice(0, 60) + (title.length > 60 ? '…' : '')) + ' | ' +
                          (desc.slice(0, 160) + (desc.length > 160 ? '…' : '')),
          og_title: ogTitle, og_image: ogImage, issues: issues.join('; ') });
      } catch (e) { rows.push({ url, issues: 'fetch error: ' + e.message }); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  rows.sort((a, b) => a.url.localeCompare(b.url));
  for (const r of rows) {
    console.log(`\n${r.issues ? '⚠' : '✓'} ${r.url}`);
    console.log('  Google:  ' + (r.google_preview || '(none)'));
    console.log('  Social:  ' + (r.og_title || '(no og:title)') + ' | image: ' + (r.og_image || 'MISSING'));
    if (r.issues) console.log('  Issues:  ' + r.issues);
  }
  const cols = ['url','title','title_len','description','desc_len','og_title','og_image','issues'];
  const csv = [cols.join(','), ...rows.map(r =>
    cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'serp-preview.csv'; a.click();
  console.log(`\nDone: ${rows.length} pages, ${rows.filter(r => r.issues).length} with issues. CSV downloaded.`);
})();
