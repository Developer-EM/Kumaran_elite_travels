# Admin performance: before → after

Measured 2026-12-11 on http://localhost:3200 (a local production build: `next build` + `next start`, signed in, warm), by `tests/perf/admin-perf.ts`. Each page: median of 3 loads in a fresh browser context (empty cache). "Usable" = from the navigation start until the page heading is on screen; "First rows" = until the first list row (or image tile) is on screen. Supabase calls are the server's requests to Supabase (database, auth, storage) for that page, logged by `tests/perf/fetch-log.cjs`; "wait" counts overlapping calls once.

The middleware runs in Next.js' edge sandbox, whose requests the log cannot see: its Supabase calls are listed per page in the text, from the code. Access tokens are signed with ES256 (asymmetric: a signature can be checked without asking Supabase Auth).

Fast 4G = Chrome's preset (165 ms latency, about 8.1 Mbps down, 1.35 Mbps up).

Each cell: before → **after**.

## Page loads, no throttling

| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard | 865 → **254** | 1865 → **1153** | 1743 → **713** | – | 24 → **24** | 1603 KB → **131 KB** | 110 KB → **110 KB** | 1474 KB → **2 KB** | 14 → **14** | 962 → **550** | 450 → **328** |
| Home hero | 854 → **270** | 2295 → **1199** | 3720 → **801** | – | 30 → **33** | 1763 KB → **318 KB** | 119 KB → **119 KB** | 1537 KB → **94 KB** | 7 → **7** | 2501 → **624** | 1492 → **226** |
| Vehicles | 855 → **237** | 1831 → **1138** | 1671 → **700** | 1842 → **1143** | 36 → **35** | 2785 KB → **652 KB** | 121 KB → **125 KB** | 2640 KB → **456 KB** | 3 → **6** | 675 → **624** | 275 → **223** |
| Packages | 746 → **231** | 1703 → **1121** | 1847 → **739** | 1718 → **1126** | 44 → **39** | 6021 KB → **510 KB** | 121 KB → **125 KB** | 5870 KB → **297 KB** | 3 → **6** | 590 → **642** | 203 → **242** |
| Services | 774 → **232** | 1757 → **1156** | 1677 → **755** | 1790 → **1161** | 40 → **37** | 4394 KB → **675 KB** | 121 KB → **125 KB** | 4245 KB → **479 KB** | 3 → **6** | 690 → **595** | 249 → **228** |
| Gallery | 746 → **247** | 1672 → **1139** | 5484 → **851** | 1693 → **1145** | 48 → **46** | 1633 KB → **1492 KB** | 121 KB → **125 KB** | 1474 KB → **1258 KB** | 4 → **7** | 820 → **695** | 247 → **272** |
| Destinations | 1577 → **235** | 2513 → **1103** | 2775 → **759** | 2526 → **1107** | 44 → **39** | 2452 KB → **1332 KB** | 121 KB → **125 KB** | 2301 KB → **1117 KB** | 3 → **6** | 1428 → **662** | 633 → **266** |
| About | 918 → **263** | 1954 → **672** | 2098 → **835** | – | 29 → **32** | 4518 KB → **1359 KB** | 121 KB → **123 KB** | 4371 KB → **1170 KB** | 3 → **6** | 836 → **691** | 301 → **260** |
| Images | 973 → **300** | 1919 → **1156** | 1957 → **881** | – | 67 → **67** | 1628 KB → **641 KB** | 112 KB → **112 KB** | 1474 KB → **479 KB** | 3 → **3** | 875 → **606** | 407 → **338** |
| Enquiries | 950 → **295** | 1882 → **1169** | 1915 → **767** | 1895 → **1173** | 25 → **25** | 1604 KB → **132 KB** | 110 KB → **110 KB** | 1474 KB → **2 KB** | 3 → **3** | 1197 → **569** | 511 → **304** |
| Contact | 858 → **301** | 1766 → **1199** | 1679 → **773** | – | 25 → **30** | 1619 KB → **1343 KB** | 119 KB → **127 KB** | 1474 KB → **1154 KB** | 5 → **8** | 801 → **748** | 313 → **267** |

## Page loads, Fast 4G

| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard | 844 → **288** | 1747 → **1151** | 2849 → **972** | – | 24 → **24** | 1603 KB → **131 KB** | 110 KB → **110 KB** | 1474 KB → **2 KB** | 14 → **14** | 1096 → **564** | 595 → **314** |
| Home hero | 1257 → **221** | 2774 → **1139** | 7151 → **951** | – | 30 → **33** | 1763 KB → **318 KB** | 119 KB → **119 KB** | 1537 KB → **94 KB** | 7 → **7** | 2472 → **606** | 784 → **208** |
| Vehicles | 948 → **268** | 1938 → **1111** | 4132 → **1006** | 1949 → **1115** | 36 → **35** | 2785 KB → **652 KB** | 121 KB → **125 KB** | 2640 KB → **456 KB** | 3 → **6** | 884 → **653** | 303 → **245** |
| Packages | 887 → **237** | 2872 → **1110** | 7918 → **945** | 2884 → **1117** | 44 → **39** | 6021 KB → **510 KB** | 121 KB → **125 KB** | 5870 KB → **297 KB** | 3 → **6** | 872 → **621** | 302 → **218** |
| Services | 874 → **229** | 1988 → **1110** | 5779 → **2392** | 2019 → **1115** | 40 → **37** | 4394 KB → **675 KB** | 121 KB → **125 KB** | 4245 KB → **479 KB** | 3 → **6** | 789 → **635** | 312 → **218** |
| Gallery | 2000 → **265** | 3962 → **1170** | 15901 → **2784** | 3980 → **1184** | 38 → **32** | 1633 KB → **1409 KB** | 121 KB → **125 KB** | 1474 KB → **1175 KB** | 4 → **7** | 1970 → **836** | 925 → **383** |
| Destinations | 1224 → **226** | 2142 → **1107** | 6316 → **2734** | 2155 → **1112** | 44 → **39** | 2452 KB → **1332 KB** | 121 KB → **125 KB** | 2301 KB → **1117 KB** | 3 → **6** | 1040 → **698** | 430 → **328** |
| About | 1070 → **257** | 2410 → **1140** | 6020 → **990** | – | 29 → **32** | 4518 KB → **1359 KB** | 121 KB → **123 KB** | 4371 KB → **1170 KB** | 3 → **6** | 1203 → **634** | 510 → **239** |
| Images | 1527 → **766** | 2432 → **1628** | 21916 → **1624** | – | 59 → **59** | 1628 KB → **536 KB** | 112 KB → **112 KB** | 1474 KB → **374 KB** | 3 → **3** | 1183 → **1303** | 504 → **743** |
| Enquiries | 1288 → **311** | 2267 → **1162** | 3281 → **1184** | 2280 → **1166** | 25 → **25** | 1604 KB → **132 KB** | 110 KB → **110 KB** | 1474 KB → **2 KB** | 3 → **3** | 1187 → **513** | 603 → **293** |
| Contact | 894 → **329** | 1978 → **1125** | 2923 → **3402** | – | 25 → **30** | 1619 KB → **1343 KB** | 119 KB → **127 KB** | 1474 KB → **1154 KB** | 5 → **8** | 870 → **801** | 307 → **325** |

## Moving between modules (sidebar)

| From → to | Normal (ms) | Fast 4G (ms) |
|---|---|---|
| Dashboard → Home hero | 1469 → **901** | 2469 → **1402** |
| Home hero → Vehicles | 1422 → **914** | 2458 → **882** |
| Vehicles → Packages | 1425 → **852** | 1440 → **870** |
| Packages → Services | 1420 → **902** | 2008 → **885** |
| Services → Gallery | 1925 → **871** | 2476 → **883** |
| Gallery → Destinations | 1451 → **888** | 7112 → **877** |
| Destinations → About | 1402 → **868** | 3432 → **868** |
| About → Images | 1436 → **898** | 2431 → **884** |
| Images → Enquiries | 1415 → **869** | 1911 → **870** |
| Enquiries → Contact | 1408 → **847** | 1897 → **849** |

## Saves

| Save | Normal (ms) | Fast 4G (ms) |
|---|---|---|
| Home hero (PUT /api/admin/hero) | 882 → **549** | 1443 → **558** |
| Contact settings (server action) | 1972 → **1648** | 4568 → **1556** |

## Supabase calls per page after (no throttling)

**Dashboard** (14 calls):

- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 194ms`
- `GET /auth/v1/user 209ms`
- `HEAD /rest/v1/vehicles?select=id 163ms`
- `HEAD /rest/v1/vehicles?select=id&is_published=eq.true 211ms`
- `HEAD /rest/v1/testimonials?select=id&is_published=eq.true 252ms`
- `HEAD /rest/v1/gallery_items?select=id 259ms`
- `HEAD /rest/v1/packages?select=id 272ms`
- `HEAD /rest/v1/places?select=id&is_published=eq.true 265ms`
- `HEAD /rest/v1/packages?select=id&is_published=eq.true 290ms`
- `HEAD /rest/v1/gallery_items?select=id&is_published=eq.true 286ms`
- `HEAD /rest/v1/services?select=id 296ms`
- `HEAD /rest/v1/testimonials?select=id 297ms`
- `HEAD /rest/v1/services?select=id&is_published=eq.true 319ms`
- `HEAD /rest/v1/places?select=id 328ms`

**Home hero** (7 calls):

- `GET /auth/v1/user 186ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 197ms`
- `GET /rest/v1/hero_section?select=*&id=eq.1 181ms`
- `GET /rest/v1/gallery_items?select=image&is_published=eq.true&show_in_home_carousel=eq. 183ms`
- `GET /rest/v1/page_content?select=data&key=eq.home_sections 196ms`
- `GET /auth/v1/user 164ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 226ms`

**Vehicles** (6 calls):

- `GET /auth/v1/user 168ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 215ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.vehicles 173ms`
- `GET /rest/v1/vehicles?select=id%2Cis_published%2Cname%2Csort_order%2Cimage%2Ccate 184ms`
- `GET /auth/v1/user 174ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 223ms`

**Packages** (6 calls):

- `GET /auth/v1/user 157ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 204ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.packages 174ms`
- `GET /rest/v1/packages?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ccat 196ms`
- `GET /auth/v1/user 242ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 242ms`

**Services** (6 calls):

- `GET /auth/v1/user 163ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 202ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.services 154ms`
- `GET /rest/v1/services?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ctag 163ms`
- `GET /auth/v1/user 164ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 228ms`

**Gallery** (7 calls):

- `GET /auth/v1/user 199ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 219ms`
- `GET /rest/v1/page_content?select=data&key=eq.site_settings 188ms`
- `GET /rest/v1/gallery_items?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ccat 258ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.gallery 272ms`
- `GET /auth/v1/user 190ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 202ms`

**Destinations** (6 calls):

- `GET /auth/v1/user 180ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 214ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.destinations 155ms`
- `GET /rest/v1/places?select=id%2Cis_published%2Cname%2Csort_order%2Cimage%2Ckick 180ms`
- `GET /auth/v1/user 265ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 266ms`

**About** (6 calls):

- `GET /auth/v1/user 244ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 245ms`
- `GET /rest/v1/page_content?select=data&key=eq.about 158ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.about 186ms`
- `GET /auth/v1/user 258ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 260ms`

**Images** (3 calls):

- `GET /auth/v1/user 261ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 267ms`
- `POST /storage/v1/object/list/media 338ms`

**Enquiries** (3 calls):

- `GET /auth/v1/user 196ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 264ms`
- `GET /rest/v1/enquiries?select=id%2Ccreated_at%2Csource%2Cname%2Cphone%2Cemail%2Cse 304ms`

**Contact** (8 calls):

- `GET /auth/v1/user 172ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 267ms`
- `GET /rest/v1/page_content?select=data&key=eq.contact 227ms`
- `GET /rest/v1/page_content?select=data&key=eq.site_settings 230ms`
- `GET /rest/v1/contact_info?select=*&id=eq.1 240ms`
- `GET /rest/v1/page_hero?select=*&page_key=eq.contact 240ms`
- `GET /auth/v1/user 232ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.aeda79fa-5ca9-4241-919f-6ebc5427300 238ms`

## What changed

1. **Sign-in check:** the middleware verifies the session token's signature itself (getClaims: ES256, Supabase's public keys kept in memory for 10 minutes) instead of asking Supabase Auth on every navigation. The page's check (requireAdmin) still asks Supabase Auth, so a session ended elsewhere is still refused. It runs once per request (React cache), and its admin_users read goes out at the same time as the Auth check. Two round trips before page data became one.
2. **Images:** a resized admin logo (48–128 px) and the 3 KB site favicon. List thumbnails at 256 px, Images page tiles at 384/640 px, image-field previews at 384 px, all through the image optimizer (AVIF/WebP).
3. **Lists:** 50 rows a page (Images: 60), with Previous/Next links. The Gallery cover, the bulk-upload numbers and the Page hero load at the same time as the rows.
4. **Live preview:** loads when it scrolls into view, and is not sent again while the form is unchanged.

The extra Supabase calls on the list, About and Contact pages (3 → 6) are the new Page hero card's own data (one call) and its live preview, which is on screen at the top of those pages. The preview loads after the page is usable and does not delay it.

## Targets

| Target | Result (local production build) |
| --- | --- |
| Server response (TTFB) < 600 ms | Met: 230–330 ms on every page, unthrottled and on Fast 4G, except Images on Fast 4G (766 ms; 300 ms unthrottled). |
| Moving between modules < 1 s | Met unthrottled (850–915 ms). On Fast 4G: met except Dashboard → Home hero (1.4 s, the hero editor's live preview and images). |
| Lists usable < 1.5 s on Fast 4G | Met: first rows at 1.1–1.2 s. |
| Saves < 1.5 s | Home hero 0.55 s: met. Contact settings 1.6 s (server action, then the page re-renders with "Saved"): just over. |
| JavaScript < 200 KB gzipped per page | Met: 110–127 KB. |
| Database queries < 100 ms | Not measurable here: each call takes 200–300 ms because of the network distance from this machine to Supabase, not the database. Check on the live host. |

## To check on the live site

Network distance to Supabase is the largest remaining cost: every Supabase call pays one round trip. Run the host in the Supabase project's region (Supabase dashboard → Project Settings → General shows it). Then check TTFB, the 100 ms query target and cold starts on the deployed site. The measurement script works against any address: `BASE_URL=https://… npx tsx tests/perf/admin-perf.ts measure after`. Note that it creates and deletes a temporary admin user.
