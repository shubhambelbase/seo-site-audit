# Site Audit — All-in-One SEO Checker

**Zero-dependency JavaScript SEO audit scripts for Node.js 18+ and the browser console.**

Audit every page in your sitemap for technical SEO problems — broken links, orphan pages, duplicate titles, missing meta tags, invalid schema, thin content, and more — in seconds, for free, with no install and no API keys.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/shubhambelbase/seo-site-audit/actions/workflows/ci.yml/badge.svg)](https://github.com/shubhambelbase/seo-site-audit/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-blue.svg)](#contributing)

---

## Why this exists

Paid SEO crawlers are powerful, but they're overkill — and overpriced — for a blog, a tool site, a docs site, or a small business website. Most technical SEO problems on small sites are simple: a dead link here, a missing description there, an orphan page nobody links to, a `noindex` left over from staging.

This toolkit catches those problems with **plain JavaScript and zero dependencies**:

- **Browser console version** — paste, press Enter, done. Nothing to install.
- **Node.js version** — one command, works on any site you own.
- **CSV reports** — every check, every page, spreadsheet-ready.
- **Private by design** — runs entirely on your machine/browser. Your site data never leaves your device.

## Quick start

### Option 1 — Browser console (easiest, 30 seconds)

1. Open your website in Chrome, Edge, or Firefox.
2. Press **F12** and open the **Console** tab.
3. Paste the contents of [`site-audit-console.js`](site-audit-console.js) and press **Enter**.
4. Watch the report print live — `<host>-<date>-seo-reports.zip` downloads automatically with every CSV and JSON report inside.

> **Note:** The console version only works on the site in the current tab (browser CORS rules). To audit another site you own, open that site first, then paste. Don't run it on Google or someone else's site — it will check *that* site's sitemap, not yours.

### Option 2 — Node.js

Requires **Node 18+** (uses built-in `fetch`). No `npm install` needed.

```bash
# Clone the repo
git clone https://github.com/shubhambelbase/seo-site-audit.git
cd seo-site-audit

# Full audit of every sitemap page
node site-audit.mjs https://example.com

# Per-URL inspection report as CSV
node inspect-urls.mjs https://example.com/sitemap-index.xml
node inspect-urls.mjs urls.txt --out report.csv

# Broken internal links + orphan pages only
node check-links.mjs https://example.com
```

## What it checks

### Page-level checks (every sitemap URL)

| Check | What it catches |
|---|---|
| HTTP status | 404s, 500s, and other errors in your sitemap |
| Redirects | Sitemap URLs that redirect instead of resolving directly |
| Response time | Pages slower than 2 seconds |
| Title tag | Missing, too short (<15), too long (>60), duplicated across pages |
| Meta description | Missing, too short (<50), too long (>160), duplicated |
| Canonical tag | Missing, or pointing to a different URL than the page itself |
| Meta robots | Accidental `noindex` blocking Google |
| H1 headings | Missing or multiple `<h1>` tags |
| Word count | Thin content under 300 words |
| Open Graph | Missing `og:title` / `og:image` (broken social shares) |
| Structured data | Invalid JSON-LD; lists schema types found (FAQPage, Article, WebApplication, BreadcrumbList, …) |
| Images | Missing `alt` text |
| Inbound links | How many internal pages link to each page |

### Site-level checks (cross-page analysis)

| Check | What it catches |
|---|---|
| Broken internal links | Dead links, with the exact pages linking to them |
| Orphan pages | Pages in the sitemap that **no** internal page links to |
| Duplicate titles/descriptions | Pages competing with each other in search results |
| Linked but not in sitemap | Pages reachable by links but missing from the sitemap |

## Example output

```
Auditing 41 pages on https://example.com...
⚠ https://example.com/  (382ms, 1344 words, schema: Organization/WebSite/SoftwareApplication/FAQPage)
    - title long (64)
    - 2/5 images missing alt
✓ https://example.com/tools  (342ms, 1000 words, schema: Organization/CollectionPage/ItemList/FAQPage/BreadcrumbList)

=== BROKEN INTERNAL LINKS: 0 ===
=== ORPHAN PAGES: 0 ===

SUMMARY: 41 pages, 44 page issues, 0 broken links, 0 orphans.
Report: site-audit.csv
```

The CSV contains one row per page with columns:
`url, status, ms, words, h1, title, description, canonical, robots, og_image, images, images_no_alt, schema_types, inbound_links, issues`

## Scripts in this repo

| File | What it does | Where it runs |
|---|---|---|
| [`site-audit-console.js`](site-audit-console.js) | All-in-one browser SEO toolkit (single crawl, every check below, bundles all CSVs + `schema-dump.json` into `<host>-<date>-seo-reports.zip`) | Browser console |
| [`site-audit.mjs`](site-audit.mjs) | Full SEO audit of all sitemap pages + `site-audit.csv` | Node.js 18+ |
| [`check-links-console.js`](check-links-console.js) | Broken internal links + orphan pages | Browser console |
| [`check-links.mjs`](check-links.mjs) | Same link & orphan check | Node.js 18+ |
| [`inspect-urls.mjs`](inspect-urls.mjs) | Per-URL status, redirects, title, canonical, robots, H1, word count → CSV | Node.js 18+ |
| [`internal-link-suggester-console.js`](internal-link-suggester-console.js) | Finds unlinked keyword mentions and suggests internal links (edit `TARGETS` first) | Browser console |
| [`serp-preview-console.js`](serp-preview-console.js) | Google result + social share preview, truncation flags | Browser console |
| [`image-audit-console.js`](image-audit-console.js) | Image size, format, alt text, lazy-loading, dimensions | Browser console |
| [`heading-outline-console.js`](heading-outline-console.js) | H1-H6 outline per page, skipped-level detection | Browser console |
| [`schema-extractor-console.js`](schema-extractor-console.js) | All JSON-LD structured data, validity, full JSON dump | Browser console |
| [`cannibalization-finder-console.js`](cannibalization-finder-console.js) | Page pairs targeting the same title/H1 keywords | Browser console |
| [`indexnow-submitter-console.js`](indexnow-submitter-console.js) | Submit all sitemap URLs to IndexNow (Bing/Yandex; set `KEY` first) | Browser console |
| [`GUIDE.md`](GUIDE.md) | Which script to run and how to read the report | — |

### Configuring `site-audit-console.js`

Edit the top of [`site-audit-console.js`](site-audit-console.js) before pasting:

- `RUN` — toggle any check (`audit`, `links`, `linkSuggestions`, `serpPreview`, `imageAudit`, `headings`, `schema`, `cannibalization`, `indexnow`).
- `TARGETS` (`{}`) — add `'keyword': '/path'` pairs to generate `internal-link-suggestions.csv` inside the ZIP.
- `INDEXNOW_KEY` (`''`) — paste your IndexNow key and set `RUN.indexnow = true` (`INDEXNOW_DRY_RUN = true` by default so nothing submits accidentally).

## Who is this for?

**Perfect for:**

- Blogs and content sites (WordPress, Ghost, Hugo, Jekyll)
- Tool and calculator sites
- Documentation and guide sites
- Portfolio, agency, and small-business sites
- Small e-commerce with server-rendered product pages
- Static sites (Astro, Next.js static export, Eleventy)

**Requirements:**

- A sitemap at `/sitemap-index.xml` (falls back to `/sitemap.xml`; nested sitemap indexes are followed recursively)
- Content present in the raw HTML (server-rendered or static)
- No aggressive bot protection blocking fetches
- Tens to a few thousand pages

## How it works

1. Fetches your sitemap and collects every page URL (following child sitemaps recursively).
2. Fetches each page — 5 concurrent requests — and parses the raw HTML with lightweight checks.
3. Cross-references all pages to find duplicates, broken internal links, and orphans.
4. Prints a readable report and exports a full CSV.

No build step, no dependencies, no tracking, no data leaves your machine.

## Limitations (honest ones)

This is a technical on-page checker, not a full SEO platform. It does **not**:

- Check Google index status, rankings, or impressions → use [Google Search Console](https://search.google.com/search-console) / its URL Inspection API
- Measure Core Web Vitals → use [PageSpeed Insights](https://pagespeed.web.dev)
- Render JavaScript → content added client-side after load is invisible to it
- Analyze backlinks or competitors

It will struggle with single-page apps, login-walled sites, huge marketplaces, and sites behind strict bot protection. **Only audit sites you own or have permission to test.**

## Suggested routine

- Run the full audit **after every deploy**.
- Run it **weekly** otherwise; fix `NOINDEX` and broken links immediately, batch the rest.
- Track the CSV over time to see issues trend down.

## Roadmap

- [ ] Google Search Console index-status checker (URL Inspection API)
- [ ] PageSpeed Insights / Core Web Vitals batch checker
- [ ] Anchor-text quality report

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Keep the zero-dependency promise: plain JavaScript, Node 18+ built-ins only, and every script must work by copy-paste (console) or a single `node` command. Run `node tests/smoke.mjs` before opening a PR.

## License

[MIT](LICENSE) — use it, modify it, ship it.
