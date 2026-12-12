/** The public renderer of each page that has a page hero (used by the admin live preview). */
import type { SiteContent } from '@/content/types';
import type { PageHeroKey } from '@/lib/page-hero';
import { renderAbout } from './pages/about';
import { renderBooking } from './pages/booking';
import { renderContact } from './pages/contact';
import { renderDestinations } from './pages/destinations';
import { renderGallery } from './pages/gallery';
import { renderPackages } from './pages/packages';
import { renderServices } from './pages/services';
import { renderVehicles } from './pages/vehicles';

export const PAGE_HERO_RENDERERS: Record<PageHeroKey, (c: SiteContent) => string> = {
  about: renderAbout,
  services: renderServices,
  packages: renderPackages,
  destinations: renderDestinations,
  gallery: renderGallery,
  vehicles: renderVehicles,
  contact: renderContact,
  booking: renderBooking,
};
