# Phase 0 — Project Analysis

**Project:** Kumaran Elite Travels website rebuild (public site + admin CMS)
**Developer:** MID Technologies · **Budget:** Rs. 25,000 (fixed) · **Delivery:** 15 Jan 2027
**Analysed:** 2 Dec 2026, against working tree on `main` @ `5d6c4cc` + uncommitted changes

> Status: analysis complete. **Stack decided 3 Dec 2026 — see §7.1.** Hosting account ownership still to be confirmed (D1).

---

## 1. Current project map

Static HTML/CSS/vanilla-JS site, no build step, no backend, no database. 55 files, ~20 MB (≈19 MB is images).

| Path | Type | Role | Status |
|---|---|---|---|
| `index.html` | page (1,429 lines) | **Home** — preserved | modified, uncommitted |
| `about.html` | page | **About Us** — preserved | modified, uncommitted |
| `services.html` | page | **Services** — preserved | **untracked** |
| `package.html` | page | **Packages** — preserved | modified, uncommitted |
| `destinations.html` | page | **Destinations** — preserved | **untracked** |
| `vehicle.html` | page | **Vehicles** — preserved | modified, uncommitted |
| `contact.html` | page | **Contact** — preserved | **untracked** |
| `book.html` | page | Legacy taxi booking form (old dark/red "Sora" design) | tracked, not approved |
| `home.css` | CSS, 3,850 lines | Core design system: tokens, nav, footer, home sections, modal, floating tabs | used by all 7 |
| `pages.css` | CSS, 1,532 lines | Inner-page components (page hero, filter pills, editorial cards, CTA band, contact form) | used by 6 inner pages (**untracked**) |
| `style.css` | CSS, 454 lines | Legacy dark theme (`--red`, `--bg:#0B0B0F`, Sora) | used by `index.html` **and** `book.html` |
| `pages.js` | JS | Shared behaviour for the 6 inner pages | **untracked** |
| inline `<script>` in `index.html` | JS, ~760 lines | Home-only behaviour (hero slideshow, stats, services filter, package toggle, polaroid gallery physics, reviews carousel) | — |
| `assets/` | 34 images | Photos, vehicle cut-outs, logo, emblem | see §6 |
| `components/ui/polaroid-line-carousel.tsx`, `demo.tsx`, `components/README.md` | React/TSX | Unused reference port of the gallery carousel (demo uses Unsplash photos). Not imported anywhere; site has no React. | cleanup candidate |
| `server.js` | Node | Local static dev server (port 3000) | dev-only |
| `wrangler.jsonc` | config | **Cloudflare Workers static-assets deploy**, worker name `kumarantourstravels`, serves repo root | deploy config |
| `robots.txt`, `sitemap.xml` | SEO | Static | sitemap has a bug (§5) |
| `README.md`, `.gitignore` | meta | 1-line README; gitignore covers `.wrangler`, `.env*` | — |

**Third-party scripts / styles:** Google Fonts (Playfair Display 400–800, Inter 300–700), Font Awesome **6.0.0-beta3** (cdnjs), Google Maps embed iframe (contact). No analytics, no tag manager, no jQuery.

**Forms (none submit to a server):**
1. Enquiry modal `#enquiryForm` — on all 7 pages → opens `wa.me` with name/phone/service/message.
2. Contact page form `#contactPageForm` — client-side validation → WhatsApp or `mailto:`.
3. `book.html` `#taxiBookingForm` — trip type, pickup, drop, date, time, passengers, vehicle, name, phone, email → WhatsApp.

**WhatsApp number `918940262025` is hard-coded in 40+ places** (HTML hrefs on every page, `pages.js` ×2, `index.html` inline JS, `book.html`). Email `kumaran3484@gmail.com` is hard-coded in HTML and in `pages.js` (`mailto:`).

### 1.1 Shared shell (header / footer)

The header, mobile menu, enquiry modal, footer, floating "Enquiry Now" tab, floating WhatsApp tab and back-to-top button are **copy-pasted into all 7 pages**. Diffing them:

- The 6 inner pages are **byte-identical** to each other, except `services.html` adds two enquiry-modal options (`Corporate Travel`, `Hotel Assistance`).
- **Home differs** from the inner pages:
  - Footer "Quick Links": Home = Home(`#home`), Services, Destinations, Our Fleet, About Us, Contact. Inner = Home, About Us, Services, **Packages**, Destinations, Our Fleet, Contact.
  - Footer email is plain text on Home, a `mailto:` link on inner pages.
  - Home's enquiry-modal WhatsApp link lacks `rel="noopener noreferrer"`.
  - Home nav first phone link contains a stray `</i>`.
  - Body class: Home `home-page`; inner `home-page inner-page`.
- **Stylesheet sets differ and order matters:**
  - Home: `style.css` → `home.css`
  - Inner pages: `home.css` → `pages.css`

**Porting consequence:** one shared layout component is correct, but it must take props for (a) the stylesheet set, (b) body class, (c) footer quick-links variant, (d) enquiry service options, so each page still renders exactly what it renders today. Normalising these differences would change the approved pages, so the port keeps them. (§8 lists them as optional fixes for you to approve.)

---

## 2. The 7 preserved pages — sections and content to make dynamic

Legend: **DB** = becomes CMS-editable; **Settings** = global ContactInfo/site settings; **Static** = stays in the template (layout copy, not in the agreement's CMS list).

### 2.1 Home (`index.html`)
| Section | Hard-coded content | Source after rebuild |
|---|---|---|
| `<head>` | title, description, keywords, OG/Twitter tags, canonical, TravelAgency JSON-LD (phone, email, address, hours) | SeoMeta(home) + Settings |
| Nav / mobile menu / modal / footer / floating tabs | 2 phones, WhatsApp, email, address, socials (3 are `href="#"`), service dropdown links | Settings |
| `home-hero` | 4 slideshow images + alts; cert badge (emblem + 3 lines); eyebrow; H1 (with `<br>`); description; 2 CTAs (text+link) | **HeroSection** (slides[], eyebrow, headline, subtext, CTA×2). Cert badge = Static |
| `stats-strip` | 4 × {number, suffix, label} | Settings (stats) — shared with About |
| `about-section` | image, eyebrow, H2, 2 paragraphs, 3 pillars, link | **AboutPage** (home teaser block) |
| `services-section-home` | 3 filter tabs; 6 cards {link, category travels/tours, image, name, desc, CTA label} | **Service** (`homeCategory`, `showOnHome`, order) |
| `destinations` (collage) | 5 tiles {image, name, tagline}, first is "prominent"; all link to `package.html` | **Destination/Place** (`isFeatured`, order) |
| `fleet-section-new` | 4 tiles {image, name, seats} — note: *different set* from vehicle page (Sedan, SUV, Innova, Tempo) | **Vehicle** (`showOnHome`, `homeLabel`, `homeSeats`) |
| `packages` | 9 cards {image, title, duration}; JS shows 3/4/6 by width + toggle | **Package** (`showOnHome`, order) |
| `gallery-section` | 7 polaroid slides {image, title, caption} defined **in the JS array**, counter text "01 / 07" | **GalleryItem** (passed to the script as JSON) |
| `reviews-section` | 4 testimonials {avatar, name, city, stars, text}; **4 dots hard-coded** | Testimonials — *not in the agreement's CMS list* → seeded, see decision D4 |

### 2.2 About (`about.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero` | breadcrumb, eyebrow, H1 with gold `<span>`, desc, 2 CTAs, 3 meta items, main + inset image, cert badge pill | **AboutPage.hero** |
| `stats-strip` | same 4 stats (pre-rendered values, unlike Home which starts at 0) | Settings (stats) |
| Story | image, "Since 2012" pill, eyebrow, H2, 2 paragraphs, 2 CTAs | **AboutPage.story** |
| Vision & Mission | eyebrow, H2, lead, 2 panels {icon, title, text} | **AboutPage.blocks** |
| Why choose us | eyebrow, H2, lead, 4 pillar cards {icon, title, text}, 3 commitment items {kicker, title, text} | **AboutPage.blocks** |
| CTA band | eyebrow, H2, text (contains phone), 2 CTAs | **AboutPage.cta** (phone from Settings) |

### 2.3 Services (`services.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero` | eyebrow, H1, desc, 2 CTAs, 3 meta items, 2 images | page-level settings (SeoMeta + `PageHero` record) |
| `#all-services` | 4 filter pills (taxi / tours / group); **6 editorial cards** {image, alt, tag label, title, desc, 2 bullet points, primary CTA (link), secondary CTA (link or enquiry preset), `data-category` multi-value} | **Service** |
| Booking steps | eyebrow, H2, lead, 3 steps | Static |
| CTA band | eyebrow, H2, text (phone), 2 CTAs | page hero/CTA record |

Note: Home shows **6 different service cards** (different titles/descriptions/images, e.g. "One Way Taxi" and "Outstation Trips" separately) from the Services page ("One Way & Outstation Taxi" combined; "Hotel & Accommodation Assistance"; "Corporate Travel & Vehicle Rentals"). They are not the same records. See decision D3.

### 2.4 Packages (`package.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero` | eyebrow, H1, desc, 2 CTAs, 3 meta, 2 images | PageHero |
| `#packages-list` | 4 filter pills (hills/temple/coastal); **9 cards** {image, category badge, duration badge, title, desc, 2 meta items with icons, inclusion chips (✓ / ✗ / custom-icon), price label "Contact for pricing (Custom)", WhatsApp CTA (prefilled text), enquiry preset} | **Package** (inclusions/exclusions arrays, priceText, durationText, metaTags) |
| CTA band | eyebrow, H2, text, enquiry button, phone button | PageHero/CTA |

### 2.5 Destinations (`destinations.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero` | eyebrow, H1, desc, 2 CTAs, 3 meta, 2 images | PageHero |
| `#destination-collections` | 4 filter pills (hills/sacred/coastal); **9 cards** {image, alt, caption kicker, name, desc, 2 CTAs (link or enquiry preset), multi-category} | **Destination/Place** |
| Circuit collections | eyebrow, H2, lead, 3 items | Static |
| CTA band | 2 CTAs | PageHero/CTA |

### 2.6 Vehicles (`vehicle.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero` | eyebrow, H1, desc, 2 CTAs (one WhatsApp), 3 meta, 2 images (main uses `--wide` modifier) | PageHero |
| `#fleet-listing` | 4 filter pills (compact/suv/group); **5 cards** {image, stage variant (`vehicle-stage--photo` for photo vs cut-out PNG), category label, name, desc, 2 spec pills {icon, text}, 3 features, WhatsApp CTA with prefilled text, secondary CTA (Book Form or enquiry)} | **Vehicle** |
| Rental options | 3 items | Static |
| CTA band | 2 CTAs incl. phone | PageHero/CTA |

### 2.7 Contact (`contact.html`)
| Section | Content | Source |
|---|---|---|
| `page-hero--compact` | eyebrow, H1, desc, call + WhatsApp CTAs, 2 images | PageHero + Settings |
| Contact info | 2 phones, email, address (with `<br>`), working hours | **ContactInfo** |
| Enquiry form | 7 service options; WhatsApp + mailto submission | form options Static; number/email from **ContactInfo** |
| Map | heading, Google Maps link + embed URL | **ContactInfo.mapEmbedUrl / mapLink** |
| CTA band | 2 CTAs | PageHero/CTA |

---

## 3. Design system (extracted tokens)

Defined in `home.css :root` and `pages.css body.inner-page`. These are kept verbatim; `styles/tokens.css` for new pages will **reference** them, not redefine them.

| Token | Value | Use |
|---|---|---|
| `--gold` | `#C58A16` | Accent, eyebrows, gold buttons |
| `--gold-light` | `#F5C85B` | Eyebrows on dark CTA band |
| `--gold-dark` | `#A6720F` | Hover (inner pages) |
| `--gold-bg` | `rgba(197,138,22,.08)` | Tinted backgrounds |
| `--black` / `--dark` | `#171717` / `#222222` | Text |
| `--gray` / `--gray-light` | `#555555` / `#888888` | Secondary text |
| `--bg-white` / `--bg-off` | `#FFFFFF` / `#F9F9F9` | Surfaces |
| `--cream` / `--cream-warm` | `#FBFAF7` / `#FBF6EF` | Alternating sections |
| `--charcoal` / `--charcoal-soft` | `#111113` / `#171719` | Stats strip, CTA band |
| `--border-light` / `--border-subtle` | `rgba(0,0,0,.06)` / `rgba(23,23,23,.08)` | Borders |
| `--shadow-sm/md/lg` | `0 2px 8px …06` / `0 4px 20px …08` / `0 8px 32px …1` | Elevation |
| `--radius-sm/md/lg` | 6 / 10 / 16 px; pills `999px`; cards 12–22 px | Shape |
| `--serif` | Playfair Display, Georgia | Headings |
| `--sans` | Inter, system | Body, buttons |
| `--transition` | `0.3s cubic-bezier(.25,.46,.45,.94)` | Motion |

**Type scale (fluid):** page H1 `clamp(32px, 4vw, 52px)`, section H2 `clamp(28px, 3.4vw, 42px)`, CTA H2 `clamp(26px, 3.2vw, 38px)`; buttons 14px/600.
**Layout:** `.inner-container` max-width 1280px, side padding 5%; `.page-section` 72px vertical; nav sticky 70px.
**Buttons:** `.btn-pill-primary` (black), `.btn-pill-secondary` (outline), `.btn-pill-gold`, `.btn-pill-light-outline` — all 999px pills, 13×28 padding.
**Components to reuse on new pages:** `page-hero` + `hero-visual-arch`, `page-breadcrumb`, `section-eyebrow eyebrow-gold`, `section-title-serif`, `section-lead`, `filter-pills`, `*-editorial-card`, `commitment-list`, `editorial-panel`, `curve-divider--*`, `cta-band`, `contact-form-panel` / `cf-field` (form styling for Booking).
**Breakpoints in use:** 1200, 1080, 1024, 991, 900, 768, 640, 600, 480 px (max-width). Plus `prefers-reduced-motion` handling.

---

## 4. Behaviour (JS) that the port must keep identical

| Behaviour | Where | Content dependency |
|---|---|---|
| Hero slideshow (5 s, pauses when hidden, respects reduced motion, lazy→eager preload) | Home inline | slide count from DB |
| Stats count-up on scroll | Home inline / `pages.js` (different durations: 1800 vs 1500 ms; Home starts at "0", About pre-renders final value) | keep both as-is |
| Services filter: shows **max 3** cards per tab | Home inline | needs `data-category` per service |
| Packages: show 3 / 4 / 6 by viewport (≤600 / ≤1024 / >1024) + toggle | Home inline | — |
| Polaroid gallery spring physics, drag, keyboard, autoplay 4.5 s | Home inline | slides array → must be injected as JSON |
| Reviews carousel, 4 hard-coded dots | Home inline | dots must be rendered per testimonial |
| Generic filter pills (`data-filter-container`, multi-category) | `pages.js` | — |
| Enquiry modal with presets (`data-enquire-service` / `data-enquire-msg`) | both | service option list |
| Contact form validation + WhatsApp/mailto | `pages.js` | number & email → must come from settings |
| Scroll entrance animation (`.dest-item, .fleet-item, .pkg-card`) | Home inline | — |

Plan: move these scripts into `public/js/home.js` and `public/js/pages.js` **unchanged in logic**, loaded via `next/script`; the only edits are reading the WhatsApp number / email / gallery slides from a `data-*` attribute or a JSON `<script type="application/json">` block rendered by the server. No React re-implementation of these widgets (a rewrite is the most likely source of visual/behavioural drift).

---

## 5. Bugs and structural problems

### Must fix (don't affect the approved look)
1. **Approved pages are uncommitted/untracked.** `services.html`, `destinations.html`, `contact.html`, `pages.css`, `pages.js` have never been committed; the other four have large uncommitted diffs. A deletion/cleanup now would be unrecoverable. → Commit as baseline first.
2. **`sitemap.xml` uses the wrong namespace** (`https://www.sitemaps.org/...`; must be `http://www.sitemaps.org/schemas/sitemap/0.9`). Search engines may reject it. It also lists `book.html` but not future detail pages. → Replace with a generated sitemap.
3. **Hard-coded WhatsApp number/email in 40+ places** — agreement requires it to come from admin settings.
4. **Images are very heavy:** logo `kumaran_logo.png` is **1.5 MB, 1600×1600**, displayed at 46 px and 80 px on every page (plus loaded as favicon). Hero/about images 0.8–1.2 MB each; `emblem_of_india.svg` is 428 KB. Customer avatars 730 KB each for ~48 px circles. Home first load ≈ 8–10 MB. Biggest Lighthouse risk. → Serve resized WebP/AVIF at the same rendered dimensions (visually identical).
5. **Header/footer duplicated 7×** with drift (§1.1).
6. **No JSON-LD on inner pages**; no `TouristTrip` for packages; no Twitter tags on inner pages.
7. **Font Awesome 6.0.0-beta3** (a pre-release) loaded render-blocking from CDN (~90 KB CSS + fonts) for ~40 icons.
8. **Contact/enquiry forms only work client-side**; nothing is logged.

### Look-affecting quirks (kept as-is unless you approve a change — see §8)
9. Social links Instagram / TripO / Facebook are `href="#"` (dead links). TripO icon reuses the company logo.
10. Home "Explore All Destinations →" and all destination tiles link to `package.html`, not `destinations.html`.
11. `book.html?service=airport|oneway|outstation` is linked 50+ times from the preserved pages, but `book.html` ignores the `service` parameter.
12. Home nav phone link has a stray `</i>`; Home footer email isn't clickable.
13. Footer quick-links differ between Home and inner pages.

### Structural
14. ~17 inline `style="…"` attributes per inner page (e.g. `.section-intro style="margin-bottom:0"`, gold eyebrow colours on CTA bands). They are part of the approved look; they'll be ported as-is in markup (converted to equivalent utility classes only if output is pixel-identical — not a priority).
15. `style.css` is a legacy dark theme still in Home's cascade (global `section{padding:100px 5%}`, `body::before` noise overlay at z-index 9999, `footer` rules). `home.css` overrides most of it, but removing it **would** shift the Home page. It stays, Home-only, same order.
16. Inline `onclick` handlers on mobile-menu links (CSP-unfriendly). Can be moved to delegated listeners without visual change.
17. Alt text: **all `<img>` on the 7 pages have `alt`** ✓. Meta title/description present on all 7 ✓. Canonicals present ✓ (`.html` URLs — see D6).

---

## 6. Assets audit

| Asset | Size | Used by preserved pages | Note |
|---|---|---|---|
| `kumaran_logo.png` | 1.5 MB | all 7 | keep (optimise) |
| `logo.jpeg` | 1.5 MB | — | **byte-identical copy of `kumaran_logo.png`** (and is actually a PNG) |
| `footer_logo.png` | 1.5 MB | — | **byte-identical copy of `kumaran_logo.png`** |
| `hero_main_banner.jpg` | 840 KB | — | **byte-identical copy of `hero_bg_1.jpg`** |
| `favicon.png` | 1.1 MB | — | unused (pages use the logo as favicon) |
| `kodai.jpg`, `ootyy.jpg` | 308 / 304 KB | — | unused (pages use `kodaikanal.jpg`, `ooty.jpg`) |
| `luxury.png`, `suv.png`, `van.png`, `sedan-car-model.png` | 3–4 KB each | — | unused icons |
| other 24 images | — | yes | keep |

Unused/duplicate total ≈ **6.6 MB**. Preliminary cleanup list (final list goes in `docs/CLEANUP_REPORT.md` with reference checks): the 8 assets above, `components/` (unused TSX), `book.html` + `style.css`-only-for-book rules (book page replaced by new Booking page — but `style.css` itself stays for Home), `server.js` (replaced by Next dev server), root `sitemap.xml`/`robots.txt` (replaced by generated routes), `wrangler.jsonc` (replaced by the new deploy config).

---

## 7. Hosting detection and stack

### What the project tells us
- `wrangler.jsonc` → the site is deployed as **Cloudflare Workers static assets** (worker `kumarantourstravels`, `nodejs_compat` flag, compat date 2026-05-10 — same date as the sitemap's `lastmod`).
- Live check (2 Dec 2026): `kumaranelitetravels.in` uses Cloudflare nameservers (`alexia`/`ken.ns.cloudflare.com`) and responds `Server: cloudflare`.
- No cPanel/PHP artefacts (`.htaccess`, `.php`, `wp-*`), no `vercel.json`/`netlify.toml`.

**Conclusion:** current hosting is very likely Cloudflare Workers. **Not confirmed:** whether that Cloudflare account belongs to the client or to MID Technologies, and whether the client has any other hosting (e.g. a cPanel plan bundled with the domain). The handover clause ("set up on the client's EXISTING domain and hosting") depends on this → **STOP AND ASK** raised.

### Why Cloudflare changes the default stack
Cloudflare Workers is not a plain Node server:
- **No persistent filesystem** → `/uploads` on disk is impossible; use **R2** object storage (free tier, no egress fees).
- **`sharp` does not run on Workers** (native binary) → image resizing/WebP conversion must happen either in the admin's browser before upload (canvas → WebP, validated again server-side) or via Cloudflare Image Transformations (has a free monthly allowance; beyond that it is paid).
- **Bundle size limit** — the Workers Free plan caps the compressed Worker size (≈3 MB; Paid ≈10 MB). A Next.js app is near that limit; Prisma's query engine adds ~1–2 MB. **Drizzle ORM** (tiny, first-class D1 support) is the safer choice than Prisma here.
- **Database:** **Cloudflare D1** (SQLite, free tier generous for this site) — same account, no extra vendor. Alternative: Neon Postgres free tier over HTTP.
- **Password hashing:** native bcrypt/argon2 bindings don't run; use Web Crypto PBKDF2-SHA256 (≥600k iterations) or `bcryptjs`.

### Recommended stack (pending your confirmation)
| Concern | Choice | Reason |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript strict**, deployed with `@opennextjs/cloudflare` | Matches spec; SSR for SEO; runs on existing Cloudflare |
| DB | **Cloudflare D1 + Drizzle ORM** (migrations + seed) | Free, same account, fits Worker size limit. *Deviation from spec's "Prisma" — justified by Workers size/runtime limits* |
| Images | **R2** + client-side resize→WebP before upload, server-side MIME/magic-byte/size validation | No `sharp` on Workers; zero ongoing cost |
| Auth | Custom session: PBKDF2 hashes, HttpOnly/Secure/SameSite=Strict cookie, session table in D1, CSRF token (double-submit + Origin check), login rate limit in D1 | Small, auditable, no paid service |
| Validation | Zod on every API/Server Action input | Spec |
| CSS | Existing `home.css`/`pages.css`/`style.css` imported **unchanged**; per-route stylesheet sets; admin uses its own small CSS (no Tailwind needed) | Preservation rule |

**Ongoing-cost risk to flag now:** if the final Worker bundle exceeds the Free plan limit, the client would need **Workers Paid (~US$5/month)**. I will measure the bundle size at the scaffold step (step 4) and report before going further. Everything else above is within free tiers for a site of this size.

### 7.1 Decision (3 Dec 2026)

The developer chose **Supabase** for the database. Final stack:

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router) + TypeScript strict | Spec default; no native runtime dependencies, so it runs on Node hosts, Vercel/Netlify, or Cloudflare (OpenNext) |
| Public pages | Server-rendered **HTML template strings** (route handlers), not JSX | JSX drops inter-element whitespace, which shifts inline layout; templates reproduce the approved markup byte-for-byte. All values HTML-escaped (`src/views/html.ts`) |
| Database | **Supabase Postgres**, schema in `supabase/migrations/`, Row Level Security on every table | Developer's choice; free tier |
| Data access | `@supabase/supabase-js` (parameterised PostgREST queries) instead of Prisma | Prisma needs the raw DB connection string and a heavy engine; supabase-js works with the provided keys and respects RLS. Injection-safe (no SQL string building) |
| Auth | **Supabase Auth** (bcrypt-hashed passwords, HttpOnly cookies via `@supabase/ssr`) + `admin_users` allow-list + server-side login throttling table | No password storage to hand-roll; JWKS available |
| Images | **Supabase Storage** bucket `media` (public read, admin-only write via RLS, 5 MB, image MIME allow-list); images resized to WebP in the admin's browser before upload | `sharp` is unavailable on some hosts; zero ongoing cost |
| Keys | Public pages read with the **publishable** key (RLS: published rows only). The **secret** key is server-only (seed/admin scripts, enquiry logging) | Least privilege |

Hosting for the Next.js app itself is still open (the client's Cloudflare account is the current host). The code has no host-specific dependencies.

**Alternatives if hosting is different:**
- *Client has shared cPanel (PHP + MySQL, no Node):* Laravel + MySQL + Blade (spec fallback). Cloudflare can stay as DNS/proxy in front.
- *Client has a VPS / Node host:* Next.js + PostgreSQL/MySQL + Prisma + local uploads with `sharp` (spec default, unchanged).

---

## 8. Agreement gaps and decisions

| # | Topic | Proposed handling |
|---|---|---|
| D1 | **Hosting / stack** | **Blocked — awaiting your answer** (§7). |
| D2 | **Booking page.** `book.html` is old-design but linked 50+ times from the preserved pages with `?service=` params. | Build a new `/booking` page in the preserved design language (`page-hero--compact` + `contact-form-panel` fields), pre-select service from `?service=`, WhatsApp redirect + optional DB log. Keep `/book.html` working via a **301 redirect to `/booking`** (query string preserved) so the 7 pages' links and any Google-indexed URL keep working without editing the preserved markup. |
| D3 | **Home service cards ≠ Services page cards.** | One `Service` table; each record has *both* home-card fields and services-page fields + `showOnHome`/`showOnServicesPage` flags. Seed reproduces both lists exactly (some records appear only in one list). Each service gets a `/services/[slug]` detail page. |
| D4 | **Testimonials** are on Home but not in the agreement's CMS list. | Seed them and render from DB, but **no admin module** (outside scope) unless you want one added. Same for the stats strip (edited under Home/hero settings). |
| D5 | **Gallery nav item.** Nav is a fixed 70 px row with 7 links + 2 phone numbers; between ~1024–1200 px it is already tight. | Expect to place **Gallery in the footer** (Quick Links) and keep the nav unchanged. Final check at 1024/1200/1440 during step 9; I'll report the outcome. |
| D6 | **URLs** — current canonicals are `/about.html` etc. | New routes are clean (`/about`, `/packages/ooty-getaway`). Old `.html` URLs → 301 to clean routes; canonical/sitemap use clean URLs. Links inside the preserved markup are rewritten to clean routes (an `href` change, not a visual change). *Confirm you're OK with this; otherwise I keep `.html` paths.* |
| D7 | **"View details" links on existing cards** (packages, services, destinations) to reach the new detail pages. | Card titles become links (no new elements, no layout change), and where a card already has a link to `package.html` it is pointed at the matching detail page. Exact locations will be listed in the step-9 report. |
| D8 | **Look-affecting quirks** §5 items 9–13 (dead social `#` links, destinations linking to packages, stray `</i>`, Home footer differences). | Preserved as-is by default. Social links become CMS fields; until the client supplies URLs they stay `#` (same look). Tell me if you want any of the others normalised. |
| D9 | Enquiry form **service option lists** differ (Home/inner 6 options, Services 8, Contact 7). | Kept per page as today. |

---

## 9. Next steps (after D1 is answered)

1. Create branch `rebuild/cms-platform`; commit the approved 7 pages as the baseline (they are currently uncommitted).
2. Baseline screenshots of the 7 pages at 375 / 768 / 1440 (Playwright, full-page, animations frozen, fixed timestamp for the hero slideshow/counters).
3. `docs/CLEANUP_REPORT.md` → cleanup commit.
4. Scaffold + shared layout → measure Worker bundle size → report.
5. … continue per the execution plan.
