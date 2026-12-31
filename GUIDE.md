# Guide: Which script should you run?

## Quick start (browser console, no install)

1. Open your website in Chrome, Edge, or Firefox.
2. Press **F12** and switch to the **Console** tab.
3. Open [`site-audit-console.js`](site-audit-console.js), copy the entire file, paste it into the console, and press **Enter**.
4. Read the report; `<host>-<date>-seo-reports.zip` downloads automatically with every CSV and JSON report inside.

The console version only works on the site in the current tab. To audit another site you own, open that site first, then paste.

## Node.js versions (terminal)

Requires Node 18+. Zero dependencies, so no `npm install` is needed.

```bash
node site-audit.mjs https://example.com
node inspect-urls.mjs https://example.com/sitemap-index.xml
node inspect-urls.mjs urls.txt --out report.csv
node check-links.mjs https://example.com
```

## Files in this repo

| File | What it does | Run where |
| --- | --- | --- |
| `site-audit-console.js` | All-in-one SEO toolkit (single crawl, every check, downloads `<host>-<date>-seo-reports.zip`) | Browser console |
| `site-audit.mjs` | Full SEO audit of all sitemap pages + CSV report | Node terminal |
| `check-links-console.js` | Broken internal links + orphan pages | Browser console |
| `check-links.mjs` | Same link check | Node terminal |
| `inspect-urls.mjs` | Per-URL status, title, canonical, robots, H1, and word count report | Node terminal |
| `internal-link-suggester-console.js` | Unlinked keyword mentions to suggested internal links (edit `TARGETS` first) | Browser console |
| `serp-preview-console.js` | Google and social preview + truncation flags | Browser console |
| `image-audit-console.js` | Image size, format, alt text, lazy-loading, and dimensions | Browser console |
| `heading-outline-console.js` | H1-H6 structure problems and skipped levels | Browser console |
| `schema-extractor-console.js` | JSON-LD inventory, validity, and JSON dump | Browser console |
| `cannibalization-finder-console.js` | Pages competing for the same title/H1 keywords | Browser console |
| `indexnow-submitter-console.js` | Submit sitemap URLs to IndexNow (set `KEY` first) | Browser console |
| `README.md` | Project overview | GitHub |
| `GUIDE.md` | This guide | GitHub |

## Reading the report

- `✓` page passed all checks. `⚠` page has issues listed under it.
- **NOINDEX**: page is blocked from Google. Fix first if unintentional.
- **Broken internal links**: links pointing to dead pages; the report lists which pages link to them.
- **Orphan pages**: in the sitemap, but no other internal page links to them. Add internal links.
- **Thin content**: under 300 words; expand or merge.
- **Duplicate title/description**: pages competing with each other; make them unique.
- **Images missing alt**: add descriptive alt text (or `alt=""` if purely decorative).
- **Title/description long**: Google may truncate them in search results.

## Requirements and limits

- Your site needs a sitemap at `/sitemap-index.xml` or `/sitemap.xml` (most static generators and WordPress SEO plugins create one).
- Content must be in the raw HTML. JavaScript-rendered content (SPAs) is invisible to these scripts.
- Works best on small and medium static sites: blogs, docs, tool sites, portfolios, small business sites, and small e-commerce.
- Does not check Google index status, rankings, Core Web Vitals, or backlinks. Use Google Search Console and PageSpeed Insights for those.
- Only audit sites you own or have permission to test.

## Suggested routine

Run the full audit after every deploy, and once a week otherwise. Fix NOINDEX and broken links right away, then batch the rest.
