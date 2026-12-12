-- Booking page (/booking): lets its banner and texts be saved in the admin's "Page hero" card
-- (Contact settings → Booking page). Needs 20261211000000_page_hero.sql and
-- 20261212000000_page_hero_text.sql first.
-- Run once in the Supabase SQL editor; running it again changes nothing.
-- The website works before and after it: without a 'booking' row the page shows its default
-- banner and texts (src/lib/page-hero.ts). Bookings themselves need no change: they are saved in
-- public.enquiries with source = 'booking', which the table already allows.

alter table public.page_hero drop constraint if exists page_hero_page_key_check;
alter table public.page_hero add constraint page_hero_page_key_check
  check (page_key in ('about','services','packages','destinations','gallery','vehicles','contact','booking'));
