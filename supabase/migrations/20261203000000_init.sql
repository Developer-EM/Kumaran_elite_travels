-- Kumaran Elite Travels — initial schema
-- Run once in Supabase: Dashboard → SQL Editor → paste → Run  (or `supabase db push`).
-- Idempotent where practical. Row Level Security is enabled on every table:
--   * anon/public  → read published content only
--   * admins       → full read/write (membership in public.admin_users)
--   * enquiries    → written by the server (secret key) only; admins can read/delete

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Admin membership. A Supabase Auth user is an admin only if listed here.
create table if not exists public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Singletons (id = 1)
-- ---------------------------------------------------------------------------
create table if not exists public.contact_info (
  id               smallint primary key default 1 check (id = 1),
  phones           jsonb not null default '[]',      -- [{ "display": "+91 89402 62025", "tel": "+918940262025" }]
  whatsapp_number  text  not null,                    -- digits only, with country code, e.g. 918940262025
  email            text  not null,
  address_line1    text  not null,
  address_line2    text  not null,
  address_line3    text  not null,
  street_address   text  not null default '',         -- structured, for JSON-LD
  locality         text  not null default '',
  region           text  not null default '',
  postal_code      text  not null default '',
  country_code     text  not null default 'IN',
  hours_text       text  not null default '',
  opening_hours    text  not null default 'Mo-Su 00:00-23:59', -- schema.org openingHours
  map_embed_url    text  not null default '',
  map_link_url     text  not null default '',
  social           jsonb not null default '{}',       -- { "instagram": "", "facebook": "", "tripo": "" }
  updated_at       timestamptz not null default now()
);

create table if not exists public.hero_section (
  id               smallint primary key default 1 check (id = 1),
  eyebrow          text not null default '',
  headline         text not null,                     -- newline = line break
  subtext          text not null default '',
  cta_primary_text text not null default '',
  cta_primary_link text not null default '',
  cta_secondary_text text not null default '',
  cta_secondary_link text not null default '',
  slides           jsonb not null default '[]',       -- [{ "image": "/assets/hero_bg_1.jpg", "alt": "…" }]
  background_video_url text,                          -- optional; plays behind the slides when set
  updated_at       timestamptz not null default now()
);

create table if not exists public.announcement_bar (
  id          smallint primary key default 1 check (id = 1),
  is_active   boolean not null default false,
  text        text not null default '',
  link_url    text,
  link_text   text,
  starts_at   timestamptz,
  ends_at     timestamptz,
  updated_at  timestamptz not null default now()
);

-- Structured page copy that is not a list entity (About page, Contact page texts, stats strip).
create table if not exists public.page_content (
  key         text primary key,                       -- 'about' | 'contact' | 'stats' | 'home_about'
  data        jsonb not null default '{}',
  updated_at  timestamptz not null default now()
);

-- Per-page SEO for static pages; entities carry their own seo_* columns.
create table if not exists public.seo_meta (
  page_key     text primary key,                      -- 'home' | 'about' | 'services' | …
  title        text not null,
  description  text not null default '',
  keywords     text not null default '',
  og_title     text,
  og_description text,
  og_image     text,
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Collections
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title           text not null,
  summary         text not null default '',
  description     text not null default '',            -- detail page body (paragraphs separated by blank lines)
  image           text not null default '',
  image_alt       text not null default '',
  gallery         jsonb not null default '[]',         -- ["/assets/…", …]
  tag_label       text not null default '',
  categories      text[] not null default '{}',        -- services page filter: taxi | tours | group
  points          text[] not null default '{}',
  primary_cta     jsonb,                               -- { "label": "…", "href": "…" }
  secondary_cta   jsonb,                               -- { "label": "…", "href": "…" } | { "label": "…", "enquire": { "service": "…", "message": "…" } }
  show_on_services_page boolean not null default true,
  sort_order      int not null default 0,
  -- Home "Our Services" card (Home shows a different set/wording than the Services page)
  show_on_home    boolean not null default false,
  home_title      text,
  home_summary    text,
  home_image      text,
  home_category   text check (home_category in ('travels', 'tours')),
  home_link       text,
  home_link_label text,
  home_sort_order int not null default 0,
  is_published    boolean not null default true,
  seo_title       text,
  seo_description text,
  og_image        text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.packages (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title           text not null,
  summary         text not null default '',
  description     text not null default '',
  image           text not null default '',
  image_alt       text not null default '',
  gallery         jsonb not null default '[]',
  category        text not null default 'hills',       -- filter key: hills | temple | coastal
  category_label  text not null default '',            -- badge, e.g. "Hill Station"
  duration_label  text not null default '',            -- e.g. "2 Days / 1 Night"
  home_duration_label text,                            -- Home card wording when it differs
  meta            jsonb not null default '[]',         -- [{ "icon": "fas fa-tag", "text": "Adventure & Nature" }]
  chips           jsonb not null default '[]',         -- [{ "kind": "yes"|"no"|"custom", "icon": "fas fa-sliders-h", "text": "Hotel" }]
  inclusions      text[] not null default '{}',        -- detail page lists
  exclusions      text[] not null default '{}',
  itinerary       jsonb not null default '[]',         -- [{ "day": 1, "title": "…", "description": "…" }]
  price_amount    numeric(10, 2),                      -- optional, INR
  price_text      text not null default 'Contact for pricing (Custom)',
  whatsapp_message text not null default '',
  enquire_service text not null default 'South India Tour Package',
  enquire_message text not null default '',
  show_on_home    boolean not null default true,
  sort_order      int not null default 0,
  is_published    boolean not null default true,
  seo_title       text,
  seo_description text,
  og_image        text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.vehicles (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text not null,
  summary         text not null default '',
  image           text not null default '',
  image_alt       text not null default '',
  image_style     text not null default 'cutout' check (image_style in ('cutout', 'photo')),
  category        text not null default 'compact',      -- filter key: compact | suv | group
  category_label  text not null default '',
  specs           jsonb not null default '[]',          -- [{ "icon": "fas fa-user", "text": "5 Seats" }]
  features        text[] not null default '{}',
  book_label      text not null default '',             -- WhatsApp button label, e.g. "Book Sedan"
  whatsapp_message text not null default '',
  secondary_cta   jsonb,
  seats           int,
  show_on_home    boolean not null default false,
  home_name       text,
  home_seats_label text,
  home_image      text,
  home_sort_order int not null default 0,
  sort_order      int not null default 0,
  is_published    boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- "Destinations" in the UI: individual places (Ooty, Madurai…). is_featured = Home collage.
create table if not exists public.places (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text not null,
  tagline         text not null default '',             -- Home collage subtitle
  kicker          text not null default '',             -- card caption, e.g. "Queen of Hills • Nilgiris"
  summary         text not null default '',
  description     text not null default '',
  image           text not null default '',
  image_alt       text not null default '',
  gallery         jsonb not null default '[]',
  categories      text[] not null default '{}',         -- hills | sacred | coastal
  primary_cta     jsonb,
  secondary_cta   jsonb,
  is_featured     boolean not null default false,
  featured_sort_order int not null default 0,
  sort_order      int not null default 0,
  is_published    boolean not null default true,
  seo_title       text,
  seo_description text,
  og_image        text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.gallery_items (
  id              uuid primary key default gen_random_uuid(),
  image           text not null,
  title           text not null default '',
  caption         text not null default '',
  category        text not null default 'Destinations',
  show_in_home_carousel boolean not null default false,
  sort_order      int not null default 0,
  is_published    boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.testimonials (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text not null default '',
  avatar      text not null default '',
  rating      smallint not null default 5 check (rating between 1 and 5),
  text        text not null,
  sort_order  int not null default 0,
  is_published boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.enquiries (
  id          uuid primary key default gen_random_uuid(),
  source      text not null check (source in ('booking', 'enquiry', 'contact')),
  name        text not null,
  phone       text not null,
  email       text,
  service     text,
  item        text,                                    -- package / vehicle / place name
  travel_date date,
  passengers  int,
  message     text,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists enquiries_created_at_idx on public.enquiries (created_at desc);

-- Admin login throttling (checked server-side before calling Supabase Auth)
create table if not exists public.login_attempts (
  id          bigint generated always as identity primary key,
  key         text not null,                           -- 'ip:<addr>' or 'email:<addr>'
  succeeded   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists login_attempts_key_time_idx on public.login_attempts (key, created_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['contact_info','hero_section','announcement_bar','page_content','seo_meta',
                           'services','packages','vehicles','places','gallery_items','testimonials']
  loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format('create trigger %I_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  -- Public-readable content (published rows only where the table has is_published)
  foreach t in array array['contact_info','hero_section','announcement_bar','page_content','seo_meta']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (true)', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all to authenticated
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;

  foreach t in array array['services','packages','vehicles','places','gallery_items','testimonials']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (is_published or public.is_admin())', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all to authenticated
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

alter table public.admin_users enable row level security;
drop policy if exists "admin read" on public.admin_users;
create policy "admin read" on public.admin_users for select to authenticated using (public.is_admin());

-- Enquiries: no public access at all. The server inserts with the secret key (bypasses RLS).
alter table public.enquiries enable row level security;
drop policy if exists "admin read" on public.enquiries;
create policy "admin read" on public.enquiries for select to authenticated using (public.is_admin());
drop policy if exists "admin delete" on public.enquiries;
create policy "admin delete" on public.enquiries for delete to authenticated using (public.is_admin());

-- Login attempts: server-only (secret key). No policies = no access for anon/authenticated.
alter table public.login_attempts enable row level security;

-- ---------------------------------------------------------------------------
-- Storage: public "media" bucket for CMS uploads (images only, 5 MB max)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects for select using (bucket_id = 'media');
drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());
