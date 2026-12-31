// IndexNow Submitter — BROWSER CONSOLE
// Open your site, F12 -> Console, paste, Enter.
// Submits all sitemap URLs to IndexNow (Bing, Yandex, Seznam, Naver...).
// NOTE: Google does not use IndexNow. This helps Bing-family indexing.
//
// SETUP (one time):
// 1. Generate a key (any 8-128 char hex-ish string), e.g. at indexnow.org
// 2. Host it at https://yourdomain.com/<YOUR-KEY>.txt containing only the key
// 3. Paste the key below, set DRY_RUN = false, run after each deploy.
(async () => {
  const KEY = '';        // <-- paste your IndexNow key here
  const DRY_RUN = true;  // <-- set false to actually submit
  if (!KEY) { console.error('Set KEY first. See setup steps at top of this script.'); return; }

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
  const host = location.host;
  const payload = {
    host,
    key: KEY,
    keyLocation: `${location.protocol === 'https:' ? location.origin : 'https://' + host}/${KEY}.txt`,
    urlList: urls.slice(0, 10000) // IndexNow limit per request
  };
  console.log(`IndexNow: ${urls.length} URLs for ${host}`);
  console.log('Key file:', payload.keyLocation);
  if (DRY_RUN) {
    console.log('DRY RUN — nothing submitted. Payload preview:', payload);
    console.log('Set DRY_RUN = false to submit for real.');
    return;
  }
  // Verify key file is reachable first
  const keyCheck = await fetch(payload.keyLocation);
  if (!keyCheck.ok) { console.error('Key file not reachable:', keyCheck.status, payload.keyLocation); return; }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload)
  });
  console.log('IndexNow response:', res.status,
    res.status === 200 ? 'OK — URLs received' :
    res.status === 202 ? 'Accepted — key validation pending' :
    res.status === 403 ? 'Forbidden — key invalid or key file mismatch' :
    res.status === 422 ? 'Unprocessable — URLs do not belong to host / key mismatch' :
    res.status === 429 ? 'Too many requests — slow down' : await res.text());
})();
