-- Home "Our Services" cards: the three taxi cards linked to /booking?service=…, a page that does
-- not exist (404). Point them at their card on the Services page (ids "svc-<slug>", with
-- scroll-margin-top under the sticky header). "Outstation Trips" is not shown on the Services
-- page, so it goes to the "One Way & Outstation Taxi" card, which covers outstation trips.
--
-- Safe to run more than once: only rows that still have a /booking link are changed, so links
-- edited in the admin afterwards are never overwritten. The website also falls back to
-- /services for any card link that does not lead to an existing page or section
-- (src/lib/service-links.ts), so no card 404s even before this runs.

update public.services
set home_link = case slug
    when 'airport-transfers'       then '/services#svc-airport-transfers'
    when 'one-way-outstation-taxi' then '/services#svc-one-way-outstation-taxi'
    when 'outstation-trips'        then '/services#svc-one-way-outstation-taxi'
  end
where slug in ('airport-transfers', 'one-way-outstation-taxi', 'outstation-trips')
  and home_link like '/booking%';

-- Any other card still pointing at the missing /booking page: the Services page.
update public.services
set home_link = '/services'
where home_link like '/booking%';
