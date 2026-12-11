-- Page heroes: the banner image (or slideshow) of the About, Services, Packages, Destinations,
-- Gallery, Vehicles and Contact pages, edited in the admin ("Page hero" card on each module).
-- One row per page. Run once in the Supabase SQL editor; running it again changes nothing.
-- The website works before and after it: until a page has a row, it shows the image it uses today.

create table if not exists public.page_hero (
  page_key         text primary key
                   check (page_key in ('about','services','packages','destinations','gallery','vehicles','contact')),
  enabled          boolean not null default true,
  mode             text not null default 'single' check (mode in ('single','slideshow')),
  image            text check (image is null or char_length(image) <= 2000),
  image_mobile     text check (image_mobile is null or char_length(image_mobile) <= 2000),
  image_alt        text not null default '' check (char_length(image_alt) <= 200),
  slides           jsonb not null default '[]'::jsonb
                   check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) <= 6),
  interval_seconds integer not null default 5 check (interval_seconds between 3 and 10),
  updated_at       timestamptz not null default now()
);

drop trigger if exists page_hero_updated_at on public.page_hero;
create trigger page_hero_updated_at before update on public.page_hero
  for each row execute function public.set_updated_at();

-- Same rules as the other page settings: everyone may read (the public pages), only admins write.
alter table public.page_hero enable row level security;
drop policy if exists "public read" on public.page_hero;
create policy "public read" on public.page_hero for select using (true);
drop policy if exists "admin write" on public.page_hero;
create policy "admin write" on public.page_hero for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Seed: each page with the image it uses today, so nothing on the website changes.
-- Contact and Gallery have no banner image today: switched off until an image is chosen.
insert into public.page_hero (page_key, enabled, mode, image, image_alt) values
  ('services',     true,  'single', '/assets/hero_vehicle.jpg', 'Kumaran Elite Travels Chauffeur Driven Taxi'),
  ('packages',     true,  'single', '/assets/ooty.jpg',         'Ooty Hill Station Tour Package'),
  ('destinations', true,  'single', '/assets/munnar.jpg',       'Munnar Hill Station Tea Valleys'),
  ('vehicles',     true,  'single', '/assets/hero_vehicle.jpg', 'Kumaran Elite Travels Premium Taxi Fleet'),
  ('gallery',      false, 'single', null,                       ''),
  ('contact',      false, 'single', null,                       '')
on conflict (page_key) do nothing;

-- About: its banner was already editable (stored in the "about" page document). Copied here as it
-- is; a document saved before the banner existed uses the About hero image, as the page does today.
insert into public.page_hero (page_key, enabled, mode, image, image_mobile, image_alt, slides, interval_seconds)
select
  'about',
  true,
  case when b ->> 'mode' = 'slideshow' then 'slideshow' else 'single' end,
  coalesce(nullif(b ->> 'image', ''), nullif(d -> 'hero' ->> 'image', ''), '/assets/about_hero.jpg'),
  nullif(b ->> 'image_mobile', ''),
  left(coalesce(b ->> 'image_alt', case when nullif(b ->> 'image', '') is null then d -> 'hero' ->> 'image_alt' end, ''), 200),
  case when jsonb_typeof(b -> 'slides') = 'array' and jsonb_array_length(b -> 'slides') <= 6 then b -> 'slides' else '[]'::jsonb end,
  case when (b ->> 'interval') ~ '^(3|4|5|6|7|8|9|10)$' then (b ->> 'interval')::int else 5 end
from (select data as d, coalesce(data -> 'banner', '{}'::jsonb) as b from public.page_content where key = 'about') s
on conflict (page_key) do nothing;
