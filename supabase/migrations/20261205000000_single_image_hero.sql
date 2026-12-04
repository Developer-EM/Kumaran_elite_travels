-- Kumaran Elite Travels — Home hero becomes one image (with the site search bar).
-- Run once after 20261204000000_hero_media_announcement.sql: Dashboard → SQL Editor → paste → Run.
-- Idempotent: safe to run more than once. Existing content is kept.
--
-- The slideshow and video modes are retired. Their columns (slides, slide_interval, video_url,
-- poster) are kept, unused, so no content is lost; media_type is always 'image' from now on.

-- Phones without a phone image crop the hero to 4:5: which part of the photo to keep
-- (0 = left edge, 50 = centre, 100 = right edge).
alter table public.hero_section
  add column if not exists image_mobile_focus smallint not null default 50;
alter table public.hero_section drop constraint if exists hero_mobile_focus_check;
alter table public.hero_section add constraint hero_mobile_focus_check check (image_mobile_focus between 0 and 100);

-- The single image defaults to today's first slide (and its description), so the hero is never empty.
update public.hero_section
   set image = coalesce(nullif(image, ''), nullif(slides -> 0 ->> 'image', ''), '/assets/hero_bg_1.jpg'),
       image_alt = case
         when image_alt = '' and coalesce(nullif(image, ''), slides -> 0 ->> 'image') = slides -> 0 ->> 'image'
           then coalesce(slides -> 0 ->> 'alt', '')
         else image_alt end,
       media_type = 'image'
 where id = 1;

-- The default photo has its subject (the car on the road) right of centre.
update public.hero_section
   set image_mobile_focus = 85
 where id = 1 and image = '/assets/hero_bg_1.jpg' and image_mobile_focus = 50;
