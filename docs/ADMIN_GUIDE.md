# Admin guide

How to change the website at **/admin**. Sign in with your admin email and password (and your
two-factor code, if you have turned it on in **Account**).

## Where things are

| Menu item | What it changes |
| --- | --- |
| Dashboard | Counts and shortcuts. |
| Enquiries | Messages sent from the website's forms. |
| Hero & home blocks | The Home page's top banner (image, video or slideshow) and its sections. |
| Customer reviews | Reviews on the Home page. |
| Vehicles, Packages, Services, Gallery, Destinations | The items on each page, **and that page's banner image** ("Page hero" card at the top). |
| About | The About page's banner ("Page hero" card) and its texts and images. |
| Images | Every image uploaded through the admin, with its web address. |
| Contact settings | Phone numbers, WhatsApp, email, address and map; the top bar; the Contact page's texts **and its banner** ("Page hero" card). |
| Account | Your email, password and two-factor authentication. |

Lists show 50 items a page. Use **Next →** and **← Previous** under the list to see more.

## Page banners ("Page hero" card)

The About, Services, Packages, Destinations, Gallery, Vehicles and Contact pages each have a
**Page hero** card at the top of their admin page. It works like the Home page's hero manager.

1. **Show banner image** — on or off.
   - Contact and Gallery have no banner today, so it starts **off**. When you switch it on, a
     banner the size of the About page's appears at the top of the page, above the map (Contact)
     or the photo wall (Gallery).
   - On the other pages, switching it off removes the photo. The title stays, on the dark
     background.
2. **Single image** or **Slideshow**.
   - Single image: upload or choose a **Hero image**. Optionally add a **Mobile image**, which
     phones (767 px wide or less) show instead. A taller crop often looks better on phones.
   - Slideshow: 2 to 6 images. Drag a slide by its handle to change the order. Give each slide its
     own description. Choose how long each slide stays, from 3 to 10 seconds (default 5).
     The slides crossfade, pause while the mouse is over the banner, and have dots to jump between
     them. Visitors who ask their device for less motion see only the first slide.
3. **Alt text** — a short description of the photo for people who can't see it, and for Google.
   Optional, up to 200 characters.
4. **Save hero**. A green message confirms the save. Only that page is updated, within a few
   seconds. If something is wrong, a red message says what, and the fields to fix are marked.

**Images:** landscape, ideally **1920 px wide or more**. JPEG, PNG or WebP, up to 5 MB. Uploads
are saved as WebP, and the website serves each visitor a size that fits their screen (as AVIF or
WebP). After an upload, the card shows the image's real size in pixels.

**Live preview:** the preview under the card shows the real page with your changes before you
save. Switch between **Phone**, **Tablet** and **Desktop**. It loads when you scroll to it.

If a banner image ever fails to load, the page shows its original image instead, so the banner is
never empty.

### Before the first use (one time, for whoever manages the database)

The banners are stored in a new table. Run
`supabase/migrations/20261211000000_page_hero.sql` once in the Supabase SQL Editor. It creates
the table and fills it with the images the pages use today, so the website looks exactly the
same afterwards. Running it again changes nothing. Until it has run, each Page hero card shows a
red notice, and saving explains what is missing. The website keeps its current banners meanwhile.

## Speed

Admin pages check your sign-in once per page instead of several times. Lists load one page of
items at a time, with small thumbnails, and the live preview loads only when you scroll to it.
Measurements: `docs/ADMIN_PERF_BASELINE.md` (before) and `docs/ADMIN_PERF_AFTER.md` (after).
