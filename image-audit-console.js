// Image Audit — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Audits every image used across sitemap pages: file size, format,
// alt text, lazy-loading, width/height (layout shift), oversized files.
// Downloads CSV. Same-origin images only (size check needs fetch access).
(async () => {
  const MAX_KB = 200; // flag images larger than this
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
  console.log('Scanning', urls.length, 'pages for images...');
  const images = new Map(); // src -> record
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const page = urls[i++];
      try {
        const html = await (await fetch(page)).text();
        for (const m of html.matchAll(/<img\s[^>]*>/gi)) {
          const tag = m[0];
          const src = tag.match(/src=["']([^"']+)["']/i)?.[1];
          if (!src || src.startsWith('data:')) continue;
          let abs;
          try { abs = new URL(src, page).href; } catch { continue; }
          const rec = images.get(abs) || { src: abs, pages: new Set(), alt: '', loading: '', width: '', height: '' };
          rec.pages.add(page);
          const alt = tag.match(/alt=["']([^"']*)["']/i)?.[1];
          if (alt) rec.alt = alt;
          rec.loading = tag.match(/loading=["']([^"']*)["']/i)?.[1] || rec.loading;
          rec.width = tag.match(/width=["']?(\d+)/i)?.[1] || rec.width;
          rec.height = tag.match(/height=["']?(\d+)/i)?.[1] || rec.height;
          images.set(abs, rec);
        }
      } catch (e) { console.warn('Failed', page, e.message); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));

  const rows = [...images.values()];
  console.log('Checking sizes for', rows.length, 'unique images...');
  let j = 0;
  async function sizeWorker() {
    while (j < rows.length) {
      const r = rows[j++];
      r.format = (r.src.split('?')[0].match(/\.(\w+)$/)?.[1] || '?').toLowerCase();
      r.used_on = r.pages.size;
      try {
        const res = await fetch(r.src);
        if (res.ok) {
          const blob = await res.blob();
          r.kb = Math.round(blob.size / 1024);
        } else {
          r.kb = '';
        }
      } catch { r.kb = ''; }
      const issues = [];
      if (!r.alt) issues.push('missing alt');
      if (typeof r.kb === 'number' && r.kb > MAX_KB) issues.push(`oversized (${r.kb} KB > ${MAX_KB})`);
      if (['png','jpg','jpeg','gif','bmp'].includes(r.format)) issues.push(`old format .${r.format} (consider webp/avif)`);
      if (!r.loading) issues.push('no loading attr (add lazy below fold)');
      if (!r.width || !r.height) issues.push('no width/height (layout shift risk)');
      r.issues = issues.join('; ');
      delete r.pages;
    }
  }
  await Promise.all(Array.from({ length: 5 }, sizeWorker));
  rows.sort((a, b) => (Number(b.kb) || 0) - (Number(a.kb) || 0));
  console.table(rows.map(({ src, kb, format, used_on, alt, issues }) =>
    ({ src: src.replace(location.origin, ''), kb, format, used_on, alt: alt || 'MISSING', issues })));
  const cols = ['src','kb','format','used_on','alt','loading','width','height','issues'];
  const csv = [cols.join(','), ...rows.map(r =>
    cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'image-audit.csv'; a.click();
  const totalKb = rows.reduce((s, r) => s + (typeof r.kb === 'number' ? r.kb : 0), 0);
  console.log(`\nDone: ${rows.length} images, ${totalKb} KB total, ${rows.filter(r => r.issues).length} with issues. CSV downloaded.`);
})();
