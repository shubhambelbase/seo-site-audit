# AGENT_CONTEXT

Zero-dependency JavaScript toolkit (`seo-site-audit`) that audits sitemap pages for technical SEO issues from Node.js 18+ or the browser DevTools console.

## Stack
- JavaScript (ESM `.mjs` for Node 18+ using built-in `fetch` and `node:fs/promises`; self-contained IIFE `.js` for browser consoles)
- Dependencies: none (zero `npm install`)
- License: MIT (`LICENSE`)

## Layout
- `site-audit-console.js`: All-in-one browser console toolkit (`RUN` flags, `TARGETS`, `INDEXNOW_KEY`, `INDEXNOW_DRY_RUN`); single crawl bundled into `<host>-<date>-seo-reports.zip` via zero-dependency store-only ZIP writer (UTF-8 filenames, CRC32)
- `site-audit.mjs`: CLI full audit across sitemap pages; outputs console summary + `site-audit.csv`
- `inspect-urls.mjs`: CLI per-URL inspection CSV from a sitemap URL, single URL, or text file (`--out` optional)
- `check-links.mjs`: CLI broken internal link, orphan page, and unlisted-link checker
- `check-links-console.js`: Browser console version of the link and orphan checker
- `internal-link-suggester-console.js`: Standalone unlinked keyword mention finder (generic `TARGETS` defaults)
- `serp-preview-console.js`: Standalone Google/social snippet preview and truncation checker
- `image-audit-console.js`: Standalone image size, format, alt, loading, and dimensions auditor
- `heading-outline-console.js`: Standalone H1-H6 structure and skipped-level checker
- `schema-extractor-console.js`: Standalone JSON-LD extractor (`schema-report.csv` + `schema-dump.json`)
- `cannibalization-finder-console.js`: Standalone title + H1 Jaccard similarity detector
- `indexnow-submitter-console.js`: Standalone IndexNow URL submitter (requires `KEY`, dry-run by default)
- `README.md`, `GUIDE.md`, `LICENSE`, `.gitignore`

## Run & Test
- `node site-audit.mjs https://example.com`
- `node inspect-urls.mjs https://example.com/sitemap-index.xml --out report.csv`
- `node check-links.mjs https://example.com`
- Browser versions: open target site, paste script contents into DevTools Console.
- Syntax check: `node --check <file>` on all 12 JS/MJS scripts.

## Conventions
- Keep all scripts single-file, dependency-free, copy-pasteable (console versions), and free of personal/specific site names (use `example.com`).
- Sitemap loading tries `/sitemap-index.xml` first and falls back to `/sitemap.xml`, validating HTTP 200 and `<loc>` entries.
- HTML entity decoding runs on extracted titles, descriptions, headings, and meta tags before length/overlap checks and CSV export.
- `site-audit-console.js` preserves the original 15 columns in `site-audit.csv` and bundles separate CSVs (`serp-preview.csv`, `image-audit.csv`, `heading-outline.csv`, `schema-report.csv`, `cannibalization.csv`, optional `internal-link-suggestions.csv`) plus `schema-dump.json` into one ZIP.
- Optional side effects (`RUN.indexnow`, `INDEXNOW_KEY`, `INDEXNOW_DRY_RUN`) default to safe/off.

## Status
- Last updated: 2026-12-31
- Replaced `site-audit-console.js` with the ZIP-bundling all-in-one SEO Toolkit (fixed sitemap fallback, Windows-safe ZIP filename, UTF-8 ZIP flag, HTML decoding, relative canonicals, homepage orphan exclusion, image size error handling, safe IndexNow dry-run, and generic `TARGETS`). Verified with `node --check` and .NET `ZipFile` extraction over all 7/8 generated reports.
- Repo: `https://github.com/shubhambelbase/seo-site-audit` (public, `main`).
