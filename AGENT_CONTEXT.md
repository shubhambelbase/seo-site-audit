# AGENT_CONTEXT

Zero-dependency JavaScript toolkit (`seo-site-audit`) that audits sitemap pages for technical SEO issues from Node.js 18+ or the browser DevTools console.

## Stack
- JavaScript (ESM `.mjs` for Node 18+ using built-in `fetch` and `node:fs/promises`; self-contained IIFE `.js` for browser consoles)
- Dependencies: none (zero `npm install`)
- License: MIT (`LICENSE`)

## Layout
- `site-audit-console.js`: All-in-one browser console suite (full audit, SERP/social checks, heading outline, schema summary, image audit, cannibalization pairs, broken/orphan/unlisted links, plus optional `CONFIG.LINK_TARGETS` and `CONFIG.INDEXNOW_KEY`); downloads `site-audit.csv`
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
- `site-audit-console.js` preserves the original 15 CSV columns and appends `og_title,og_description,twitter_card,heading_issues,schema_issues,image_issues`.
- Optional side effects (`DOWNLOAD_SCHEMA_JSON`, `INDEXNOW_KEY`, `INDEXNOW_DRY_RUN`) default to safe/off.

## Status
- Last updated: 2026-12-31
- Added 7 extra standalone console tools from `seo-scripts (1).zip`, merged them into `site-audit-console.js`, stripped all specific site references, and verified all 12 scripts pass `node --check` and end-to-end mock-server tests.
- Repo: `https://github.com/shubhambelbase/seo-site-audit` (public, `main`).
