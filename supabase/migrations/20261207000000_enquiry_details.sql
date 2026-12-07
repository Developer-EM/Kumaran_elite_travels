-- Kumaran Elite Travels — website enquiry form ("Plan Your Journey" popup) saves enquiries.
-- Run once after 20261205000000_single_image_hero.sql: Dashboard → SQL Editor → paste → Run.
-- Idempotent and additive: no column is changed or removed, and existing enquiries are untouched.
--
-- The form needs no new columns. A popup enquiry is stored as:
--   source = 'enquiry', name, phone ("+91 98765 43210"), service, travel_date, message,
--   item       = destination or package (tour enquiries),
--   passengers = passengers, or adults + children (tour enquiries),
--   details    = { "kind", "pickup", "drop", "travel_time" ("HH:MM"), "return_date" ("YYYY-MM-DD"),
--                  "days", "adults", "children", "vehicle", "flight_number",
--                  "contact_method" ("WhatsApp" | "Call"), "page", "ip_hash" }
--   (keys with no value are left out). ip_hash is a keyed hash of the visitor's IP, used only to
--   limit repeat submissions; the address itself is never stored.
--
-- This migration only speeds up that repeat-submission check and documents the JSON. The site
-- works before it is run.

create index if not exists enquiries_ip_hash_recent_idx
  on public.enquiries ((details ->> 'ip_hash'), created_at desc)
  where source = 'enquiry';

create index if not exists enquiries_phone_recent_idx
  on public.enquiries (phone, created_at desc)
  where source = 'enquiry';

comment on column public.enquiries.details is
  'Extra enquiry fields. Popup enquiries (source = enquiry): kind, pickup, drop, travel_time, return_date, days, adults, children, vehicle, flight_number, contact_method, page, ip_hash.';
