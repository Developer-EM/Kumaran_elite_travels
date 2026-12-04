-- Kumaran Elite Travels — Home hero media modes + announcement bar styling.
-- Run once after 20261203000000_init.sql: Dashboard → SQL Editor → paste → Run (or `supabase db push`).
-- Idempotent: safe to run more than once. Existing content is kept.

-- ---------------------------------------------------------------------------
-- Hero: full-screen media only (image | video | slideshow)
-- ---------------------------------------------------------------------------
do $$
begin
  -- The optional background video becomes the hero's video source.
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'hero_section' and column_name = 'background_video_url')
     and not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'hero_section' and column_name = 'video_url') then
    alter table public.hero_section rename column background_video_url to video_url;
  end if;
end $$;

alter table public.hero_section
  add column if not exists video_url      text,                                  -- MP4/WebM (uploaded or https URL)
  add column if not exists media_type     text     not null default 'slideshow',
  add column if not exists image          text,                                  -- image mode: desktop image
  add column if not exists image_mobile   text,                                  -- image mode: optional phone image
  add column if not exists image_alt      text     not null default '',          -- empty = decorative
  add column if not exists poster         text,                                  -- video mode: still shown before/without playback
  add column if not exists slide_interval smallint not null default 5;           -- slideshow: seconds per slide
-- slides (jsonb [{ "image": "...", "alt": "..." }]) and updated_at already exist.

-- The text/button columns are no longer shown on the site. They are kept (not dropped) so no
-- content is lost; the headline needs a default so the admin can save without it.
alter table public.hero_section alter column headline set default '';

alter table public.hero_section drop constraint if exists hero_media_type_check;
alter table public.hero_section add constraint hero_media_type_check check (media_type in ('image', 'video', 'slideshow'));
alter table public.hero_section drop constraint if exists hero_slide_interval_check;
alter table public.hero_section add constraint hero_slide_interval_check check (slide_interval between 2 and 30);
alter table public.hero_section drop constraint if exists hero_slides_max_check;
alter table public.hero_section add constraint hero_slides_max_check check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) <= 8);

-- Seed: the site is never empty. Keep today's slideshow, and give image mode today's first image.
insert into public.hero_section (id, headline, media_type, image, slides)
values (1, '', 'slideshow', '/assets/hero_bg_1.jpg',
        '[{"image": "/assets/hero_bg_1.jpg", "alt": ""}, {"image": "/assets/hero_bg_2.jpg", "alt": ""},
          {"image": "/assets/hero_bg_3.jpg", "alt": ""}, {"image": "/assets/munnar.jpg", "alt": ""}]')
on conflict (id) do nothing;
update public.hero_section
   set image = coalesce(nullif(slides -> 0 ->> 'image', ''), '/assets/hero_bg_1.jpg')
 where id = 1 and (image is null or image = '');

-- ---------------------------------------------------------------------------
-- Announcement bar: link target and colours
-- ---------------------------------------------------------------------------
alter table public.announcement_bar
  add column if not exists link_new_tab boolean not null default false,
  add column if not exists bg_color     text    not null default '#111113',
  add column if not exists text_color   text    not null default '#ffffff';

alter table public.announcement_bar drop constraint if exists announcement_colors_check;
alter table public.announcement_bar add constraint announcement_colors_check
  check (bg_color ~ '^#[0-9a-fA-F]{6}$' and text_color ~ '^#[0-9a-fA-F]{6}$');

-- Seed today's message (only when no message has been written yet).
insert into public.announcement_bar (id, is_active, text)
values (1, true, 'Discover South India with Kumaran Elite Travels')
on conflict (id) do nothing;
update public.announcement_bar
   set text = 'Discover South India with Kumaran Elite Travels', is_active = true
 where id = 1 and text = '';

-- ---------------------------------------------------------------------------
-- Storage: the "media" bucket also accepts hero videos (MP4/WebM, 25 MB).
-- Images stay limited to 5 MB by the upload endpoint (src/lib/admin/media.ts).
-- ---------------------------------------------------------------------------
update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'video/mp4', 'video/webm']
 where id = 'media';
