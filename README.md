# Site Audit: All-in-One SEO Checker

A zero-dependency JavaScript toolkit that audits every page in your sitemap for common technical SEO problems. Run it from your **browser console** or with **Node.js**. No install, no API keys, and no sign-up.

Built for small, static, server-rendered websites (tool sites, blogs, docs, portfolios, and small business sites) to catch issues that hurt rankings in seconds.

## What it checks

For every URL in your sitemap:

- HTTP status and redirects
- Response time (flags pages slower than 2s)
- Title tag: present, length (15-60 chars after decoding HTML entities), duplicates across pages
- Meta description: present, length (50-160 chars), duplicates (matches either attribute order)
- Canonical tag: present and self-referencing (resolves relative URLs)
- Meta robots: flags accidental `noindex`
- Exactly one `<h1>` per page
- Word count (flags thin content under 300 words)
- Open Graph tags (`og:title`, `og:image`)
- JSON-LD structured data: present, valid JSON, schema types listed
- Images missing `alt` text
- Broken internal links (with the pages linking to them)
- Orphan pages (in the sitemap, with no inbound internal links; excludes the homepage)
- Inbound internal link count per page

Output: a readable console report plus a downloadable **CSV** with full details for every page.

## Usage: Browser console (easiest)

1. Open your website in Chrome, Edge, or Firefox.
2. Press **F12** and open the **Console** tab.
3. Paste the contents of [`site-audit-console.js`](site-audit-console.js) and press **Enter**.
4. Watch the report print; `site-audit.csv` downloads automatically when finished.

> The console version only works on the site in the current tab because of browser CORS rules. To audit another site you own, open that site first, then paste.

## Usage: Node.js

Requires Node 18+ (uses built-in `fetch`). No `npm install` needed.

```bash
# Full audit (reads /sitemap-index.xml, falls back to /sitemap.xml)
node site-audit.mjs https://example.com

# Per-URL inspection report as CSV (sitemap URL or text file of URLs)
node inspect-urls.mjs https://example.com/sitemap-index.xml
node inspect-urls.mjs urls.txt --out report.csv

# Broken internal links and orphan pages only
node check-links.mjs https://example.com
```

`site-audit.mjs` checks `/sitemap-index.xml` first, falls back to `/sitemap.xml` if needed, follows nested sitemap indexes recursively, audits every page, and writes `site-audit.csv` in the current folder.

## Example output

```text
Auditing 3 pages on https://example.com...
✓ https://example.com/  (7ms, 324 words, schema: WebSite)
✓ https://example.com/about  (15ms, 328 words, schema: WebSite)
⚠ https://example.com/orphan  (17ms, 24 words, schema: none)
    - INVALID JSON-LD schema
    - description short (5)
    - no canonical
    - NOINDEX
    - H1 count 0
    - thin content (24 words)
    - no og:title
    - no og:image
    - 1/1 images missing alt

=== BROKEN INTERNAL LINKS: 1 ===
  404 https://example.com/broken  <- https://example.com/
=== ORPHAN PAGES: 1 ===
  https://example.com/orphan

SUMMARY: 3 pages, 9 page issues, 1 broken links, 1 orphans.
Report: site-audit.csv
```

## Scripts in this repo

| File | What it does | Where it runs |
| --- | --- | --- |
| [`site-audit.mjs`](site-audit.mjs) | Full SEO audit of all sitemap pages + `site-audit.csv` | Node.js 18+ |
| [`site-audit-console.js`](site-audit-console.js) | Same full audit + automatic CSV download | Browser console |
| [`inspect-urls.mjs`](inspect-urls.mjs) | Per-URL status, redirects, title, canonical, robots, H1, and word count CSV | Node.js 18+ |
| [`check-links.mjs`](check-links.mjs) | Broken internal links, orphan pages, and linked URLs missing from sitemap | Node.js 18+ |
| [`check-links-console.js`](check-links-console.js) | Same link and orphan check | Browser console |

See [GUIDE.md](GUIDE.md) for a quick walkthrough on choosing a script and reading the report.

## How it works

1. Fetches your sitemap (`/sitemap-index.xml`, falling back to `/sitemap.xml`, and following child sitemaps recursively) to collect page URLs.
2. Fetches each page (5 concurrent requests) and parses the raw HTML with lightweight checks.
3. Cross-references pages to find duplicate titles and descriptions, broken internal links, and orphan pages.
4. Prints a summary and exports a CSV file.

## Limitations

This is a technical on-page checker, not a full SEO platform. It does **not**:

- Check Google index status, rankings, or impressions (use Google Search Console or its API)
- Measure Core Web Vitals (use PageSpeed Insights)
- Render JavaScript (content added client-side after load is invisible to it)
- Analyze backlinks or competitors

It works best on sites where:

- Pages are listed in a sitemap
- Content is present in the raw HTML (static sites, WordPress, Astro, Hugo, Jekyll, docs, blogs, tool sites, small e-commerce)
- There is no aggressive bot protection blocking fetches
- The site has tens to a few thousand pages

It will struggle with single-page apps, login-walled sites, large marketplaces, and sites behind strict bot protection. Only audit sites you own or have permission to test.

## License

[MIT](LICENSE): use it, modify it, and ship it.
