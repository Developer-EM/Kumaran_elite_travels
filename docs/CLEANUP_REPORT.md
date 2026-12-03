# Cleanup Report

**Branch:** `rebuild/cms-platform` · **Baseline commit (before cleanup):** `c34e7a9`
Revert the whole cleanup with `git revert <cleanup commit>`.

## Method

For every candidate, `git grep -F <filename>` was run across the entire repository (all HTML pages including `book.html`, `home.css`, `pages.css`, `style.css`, `pages.js`, the inline Home script, `sitemap.xml`, `robots.txt`, `wrangler.jsonc`). A file is deleted only if it has **zero references**. All 21 visual baselines (7 pages × 375/768/1440) were re-captured after the deletion and compared — see "Verification".

## Deleted in the cleanup commit

| File | Size | Reason | References found |
|---|---|---|---|
| `assets/logo.jpeg` | 1.5 MB | Byte-identical duplicate of `assets/kumaran_logo.png` (MD5 `0df54f92…`); also mis-named (it is a PNG) | none |
| `assets/footer_logo.png` | 1.5 MB | Byte-identical duplicate of `assets/kumaran_logo.png` | none |
| `assets/hero_main_banner.jpg` | 840 KB | Byte-identical duplicate of `assets/hero_bg_1.jpg` (MD5 `3d3b72c0…`) | none |
| `assets/favicon.png` | 1.1 MB | Unused; every page uses `kumaran_logo.png` as its icon | none |
| `assets/kodai.jpg` | 308 KB | Unused older photo; pages use `kodaikanal.jpg` | none |
| `assets/ootyy.jpg` | 304 KB | Unused older photo; pages use `ooty.jpg` | none |
| `assets/luxury.png` | 4 KB | Unused icon from an earlier design | none |
| `assets/suv.png` | 4 KB | Unused icon from an earlier design (pages use `xuv.png`) | none |
| `assets/van.png` | 4 KB | Unused icon from an earlier design | none |
| `assets/sedan-car-model.png` | 4 KB | Unused icon from an earlier design (pages use `sedan.jpg`) | none |
| `components/ui/polaroid-line-carousel.tsx` | 512 lines | Unused React reference port of the gallery; the live gallery is the vanilla JS in `index.html`. Nothing imports it | none |
| `components/ui/demo.tsx` | 21 lines | Demo for the above, using third-party Unsplash photos | none |
| `components/README.md` | — | Docs for the removed demo component | none |

**Total removed:** 13 files, ≈ 6.6 MB.

## Kept on purpose (will be replaced later, not deleted now)

| File | Why it stays for now | Replaced in |
|---|---|---|
| `style.css` | Legacy dark theme, but still in the **Home** page's cascade (global `section` padding, `body::before` noise overlay, footer rules). Removing it changes Home. It will stay loaded on Home only. | never (kept) |
| `book.html` | Old design, but linked 50+ times from the preserved pages (`book.html?service=…`). Removing it now would create dead links. | Step 9 — new `/booking` page + 301 redirect from `/book.html` |
| `server.js` | Serves the legacy static site for regenerating visual baselines until the port is done. | Step 5 (removed after port) |
| `sitemap.xml`, `robots.txt` | Live SEO files until generated routes exist. | Step 10 |
| `wrangler.jsonc` | Current production deploy config. | Deployment step |
| The 7 page HTML files, `home.css`, `pages.css`, `pages.js` | Preserved pages — moved into the new structure in step 5, not deleted. | Step 5 (moved) |

## Verification

- `git grep` reference check: zero hits for each deleted path.
- Visual regression after deletion: all 21 captures match the baseline.

| Check | Result |
|---|---|
| 21 captures vs baseline (legacy paths, after deletion) | **PASS — all 21 match** |
