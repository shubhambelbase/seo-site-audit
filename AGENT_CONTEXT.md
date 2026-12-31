# AGENT_CONTEXT

Zero-dependency JavaScript toolkit (`seo-site-audit`) that audits sitemap pages for technical SEO issues from Node.js 18+ or the browser DevTools console.

## Stack
- JavaScript (ESM `.mjs` for Node 18+ using built-in `fetch` and `node:fs/promises`; self-contained IIFE `.js` for browser consoles)
- Dependencies: none (zero `npm install`)
- License: MIT (`LICENSE`)

## Layout
- `site-audit.mjs`: CLI full audit across sitemap pages; outputs console summary + `site-audit.csv`
- `site-audit-console.js`: Browser console version of the full audit; auto-downloads `site-audit.csv`
- `inspect-urls.mjs`: CLI per-URL inspection CSV from a sitemap URL, single URL, or text file (`--out` optional)
- `check-links.mjs`: CLI broken internal link, orphan page, and non-sitemap link checker
- `check-links-console.js`: Browser console version of the link and orphan checker
- `README.md`: GitHub project overview and usage instructions
- `GUIDE.md`: Quick-start guide and report glossary
- `LICENSE`: MIT license (SUBHAM BELBASE)
- `.gitignore`: Excludes generated `*.csv`, OS/editor files, logs, and temp files

## Run & Test
- `node site-audit.mjs https://example.com`
- `node inspect-urls.mjs https://example.com/sitemap-index.xml --out report.csv`
- `node check-links.mjs https://example.com`
- Browser versions: open target site, paste file contents in DevTools Console.
- Syntax check: `node --check <file>` on all 5 JS/MJS scripts.

## Conventions
- Keep all scripts single-file, dependency-free, and copy-pasteable for console versions.
- Sitemap loading tries `/sitemap-index.xml` first and falls back to `/sitemap.xml`, validating HTTP 200 and `<loc>` entries.
- HTML entity decoding runs on extracted titles/descriptions/meta values before length checks and CSV export.
- Relative canonicals resolve against the page URL; homepage (`origin` and `origin + '/'`) is excluded from orphan reporting.

## Status
- Last updated: 2026-12-31
- Verified locally with `node --check` and an end-to-end mock HTTP server covering all 5 scripts (including `/sitemap.xml` fallback, decoded `&amp;` title length, relative canonical, reversed meta attribute order, orphan/broken detection, and no-arg CLI error handling).
- Next steps: none (published as public repo `https://github.com/shubhambelbase/seo-site-audit` with topics `seo`, `technical-seo`, `sitemap`, `nodejs`, `javascript`, `zero-dependency`).
