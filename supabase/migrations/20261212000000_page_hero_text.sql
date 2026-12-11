-- Page hero texts: the eyebrow label, heading (and its highlighted words), description, buttons and
-- trust row of the About, Services, Packages, Destinations, Gallery, Vehicles and Contact heroes,
-- edited in the admin's "Page hero" card. Needs 20261211000000_page_hero.sql first.
-- Run once in the Supabase SQL editor; running it again changes nothing.
-- The website works before and after it: an empty (null) text shows the page's current text.

alter table public.page_hero
  add column if not exists eyebrow       text check (eyebrow is null or char_length(eyebrow) <= 60),
  add column if not exists heading       text check (heading is null or char_length(heading) <= 120),
  add column if not exists highlight     text check (highlight is null or char_length(highlight) <= 120),
  add column if not exists description   text check (description is null or char_length(description) <= 400),
  add column if not exists buttons       jsonb check (buttons is null or (jsonb_typeof(buttons) = 'array' and jsonb_array_length(buttons) <= 2)),
  add column if not exists trust_enabled boolean,
  add column if not exists trust_items   jsonb check (trust_items is null or (jsonb_typeof(trust_items) = 'array' and jsonb_array_length(trust_items) <= 5));

-- A page without a row yet gets one with the image it shows today (as the first migration seeds).
insert into public.page_hero (page_key, enabled, mode, image, image_alt) values
  ('services',     true,  'single', '/assets/hero_vehicle.jpg', 'Kumaran Elite Travels Chauffeur Driven Taxi'),
  ('packages',     true,  'single', '/assets/ooty.jpg',         'Ooty Hill Station Tour Package'),
  ('destinations', true,  'single', '/assets/munnar.jpg',       'Munnar Hill Station Tea Valleys'),
  ('vehicles',     true,  'single', '/assets/sedan.jpg',        'Kumaran Elite Travels Premium Taxi Fleet'),
  ('gallery',      false, 'single', null,                       ''),
  ('contact',      false, 'single', null,                       ''),
  ('about',        true,  'single', '/assets/about_hero.jpg',   '')
on conflict (page_key) do nothing;

-- Seed: each page with its CURRENT hero text, so every page reads word for word as before.
-- Only rows whose texts were never saved (heading is null) are filled.
update public.page_hero h set
  eyebrow = v.eyebrow, heading = v.heading, highlight = v.highlight, description = v.description,
  buttons = v.buttons, trust_enabled = v.trust_enabled, trust_items = v.trust_items
from (values
  ('services', 'WHAT WE OFFER', 'Complete Travel & Taxi Services in Trichy', 'Taxi Services',
   'From punctual Trichy International Airport transfers and fixed-rate one-way drops to customized South India tour packages, hotel assistance, corporate transport, and group vehicle rentals.',
   null::jsonb, null::boolean, null::jsonb),
  ('packages', 'CURATED ITINERARIES', 'South India Tour Packages', 'Tour Packages',
   'Discover curated travel packages from Trichy to misty hill stations, sacred temple towns, coastal landmarks, and Tamil Nadu heritage circuits — tailored to your dates and group size.',
   null, null, null),
  ('destinations', 'EXPLORE SOUTH INDIA', 'Scenic Hills, Sacred Cities & Coastal Gateways', 'Coastal',
   'Travel comfortably from Trichy across more than 120 South Indian cities — from misty tea sanctuaries in the Western Ghats to timeless temple corridors and ocean horizons.',
   null, null, null),
  ('vehicles', 'OUR FLEET', 'Well-Maintained Vehicles for Every Trip', 'Vehicles',
   'Choose from clean, air-conditioned hatchbacks, sedans, spacious SUVs, Toyota Innova Hycross MPVs, and 12–14 seater Tempo Travellers driven by experienced Tamil Nadu chauffeurs.',
   null, null, null),
  ('gallery', 'OUR GALLERY', 'Moments From Our Journeys', null,
   'Hill stations, temple towns and coastal getaways across South India, travelled with our guests from Trichy.',
   '[{"label":"View Tour Packages","href":"/packages","show":true,"icon":"fas fa-arrow-right"}]'::jsonb, null, null)
) as v(page_key, eyebrow, heading, highlight, description, buttons, trust_enabled, trust_items)
where h.page_key = v.page_key and h.heading is null;

-- About and Contact: their hero texts were already editable in their page documents (page_content).
-- Copied from there as they are: "*words*" in the title is the highlight. A document without a
-- value keeps the original text.
update public.page_hero h set
  eyebrow     = left(coalesce(nullif(btrim(d -> 'hero' ->> 'eyebrow'), ''), 'SINCE 2012 • TIRUCHIRAPPALLI'), 60),
  heading     = left(replace(coalesce(nullif(btrim(d -> 'hero' ->> 'title'), ''), 'Trichy''s Trusted Partner for *South India* Journeys'), '*', ''), 120),
  highlight   = left(substring(coalesce(nullif(btrim(d -> 'hero' ->> 'title'), ''), 'Trichy''s Trusted Partner for *South India* Journeys') from '\*([^*]+)\*'), 120),
  description = left(coalesce(nullif(btrim(d -> 'hero' ->> 'description'), ''),
                  'Headquartered in Tiruchirappalli, Kumaran Elite Travels delivers dependable taxi services, airport transfers, outstation trips, and thoughtfully planned tour packages for families, groups, pilgrims, and corporate travellers.'), 400),
  buttons     = coalesce(
                  (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('label', b ->> 'label', 'href', coalesce(b ->> 'href', ''), 'show', true, 'icon', b ->> 'icon')) order by n) from (
                     select b, n from jsonb_array_elements(case when jsonb_typeof(d -> 'hero' -> 'actions') = 'array' then d -> 'hero' -> 'actions' else '[]'::jsonb end) with ordinality as a(b, n)
                     where jsonb_typeof(b) = 'object' order by n limit 2) x),
                  '[{"label":"Explore Services","href":"/services","show":true,"icon":"fas fa-arrow-right"},{"label":"Contact Our Team","href":"/contact","show":true}]'::jsonb),
  trust_items = coalesce(
                  (select jsonb_agg(jsonb_build_object('text', left(m ->> 'text', 60), 'icon', coalesce(nullif(m ->> 'icon', ''), 'fas fa-check-circle')) order by n) from (
                     select m, n from jsonb_array_elements(case when jsonb_typeof(d -> 'hero' -> 'meta') = 'array' then d -> 'hero' -> 'meta' else '[]'::jsonb end) with ordinality as a(m, n)
                     where nullif(btrim(m ->> 'text'), '') is not null order by n limit 5) x),
                  case when d -> 'hero' -> 'meta' is null then
                    '[{"text":"Safe & Reliable","icon":"fas fa-shield-alt"},{"text":"Transparent Pricing","icon":"fas fa-tag"},{"text":"24/7 Available","icon":"fas fa-clock"}]'::jsonb
                  else '[]'::jsonb end)
from (select coalesce((select data from public.page_content where key = 'about'), '{}'::jsonb) as d) s
where h.page_key = 'about' and h.heading is null;

update public.page_hero h set trust_enabled = jsonb_array_length(trust_items) > 0
where h.page_key = 'about' and h.trust_enabled is null;

update public.page_hero h set
  eyebrow     = left(coalesce(nullif(btrim(d -> 'hero' ->> 'eyebrow'), ''), '24/7 TRAVEL DESK'), 60),
  heading     = left(replace(coalesce(nullif(btrim(d -> 'hero' ->> 'title'), ''), 'Connect With *Kumaran Elite* Travels'), '*', ''), 120),
  highlight   = left(substring(coalesce(nullif(btrim(d -> 'hero' ->> 'title'), ''), 'Connect With *Kumaran Elite* Travels') from '\*([^*]+)\*'), 120),
  description = left(coalesce(nullif(btrim(d -> 'hero' ->> 'description'), ''),
                  'Need an airport pickup, outstation cab, Tempo Traveller, or custom South India tour quote? Reach our Tiruchirappalli travel desk anytime by phone, WhatsApp, or email.'), 400)
from (select coalesce((select data from public.page_content where key = 'contact'), '{}'::jsonb) as d) s
where h.page_key = 'contact' and h.heading is null;

-- Vehicles: its hero is now a full-width banner like About's. The old framed photo is a cut-out car
-- on white that does not work full width; a row still on it (never changed in the admin) moves to
-- the new default banner photo.
update public.page_hero set image = '/assets/sedan.jpg'
where page_key = 'vehicles' and mode = 'single' and image = '/assets/hero_vehicle.jpg' and image_mobile is null;
