// Keyword Cannibalization Finder — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Compares title + H1 keywords across all sitemap pages and flags page
// pairs targeting nearly the same keywords (they compete in Google).
// Similarity = Jaccard overlap of meaningful title/H1 words. Downloads CSV.
(async () => {
  const THRESHOLD = 0.45; // flag pairs at/above this similarity
  const STOP = new Set('the a an and or of to in for on with your you free online how what is are vs'.split(' '));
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
  const pick = (h, re) => decodeEntities((h.match(re)?.[1] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const tokens = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));
  const urls = [...new Set(await loadSitemapUrls())];
  if (!urls.length) { console.error('No URLs found in sitemap.'); return; }
  console.log('Comparing keywords across', urls.length, 'pages...');
  const pages = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      try {
        const html = await (await fetch(url)).text();
        const title = pick(html, /<title[^>]*>([^<]*)<\/title>/i);
        const h1 = pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i);
        pages.push({ url, title, h1, words: tokens(title + ' ' + h1) });
      } catch (e) { console.warn('Failed', url, e.message); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));

  const pairs = [];
  for (let a = 0; a < pages.length; a++) {
    for (let b = a + 1; b < pages.length; b++) {
      const A = pages[a].words, B = pages[b].words;
      if (!A.size || !B.size) continue;
      const shared = [...A].filter(w => B.has(w));
      const sim = shared.length / new Set([...A, ...B]).size;
      if (sim >= THRESHOLD) pairs.push({
        similarity: Math.round(sim * 100) + '%',
        page_a: pages[a].url, title_a: pages[a].title,
        page_b: pages[b].url, title_b: pages[b].title,
        shared_keywords: shared.join(' ')
      });
    }
  }
  pairs.sort((x, y) => parseInt(y.similarity) - parseInt(x.similarity));
  if (!pairs.length) console.log('No cannibalization pairs above', THRESHOLD * 100 + '% similarity. Clean.');
  pairs.forEach(p => console.log(
    `\n${p.similarity} similar — shared: ${p.shared_keywords}\n  A: ${p.page_a}\n     "${p.title_a}"\n  B: ${p.page_b}\n     "${p.title_b}"`));
  const cols = ['similarity','page_a','title_a','page_b','title_b','shared_keywords'];
  const csv = [cols.join(','), ...pairs.map(p =>
    cols.map(c => `"${String(p[c]).replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'cannibalization.csv'; a.click();
  console.log(`\nDone: ${pairs.length} competing pairs found. CSV downloaded.`);
  console.log('Fix: differentiate titles/H1s, merge pages, or canonical one to the other.');
})();
