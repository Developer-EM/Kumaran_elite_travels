/**
 * What the CMS edits. Each collection maps to one Supabase table (supabase/migrations); each
 * singleton to a one-row table or a page_content JSON document. Field names are the real column
 * names / JSON paths, so nothing here invents storage.
 */
import type { Field, Option, PipeKey } from './fields';

const SLUG_PATTERN = '^[a-z0-9]+(-[a-z0-9]+)*$';
const slug: Field = {
  kind: 'text',
  name: 'slug',
  label: 'URL slug',
  required: true,
  max: 80,
  pattern: SLUG_PATTERN,
  patternMessage: 'Lowercase letters, digits and single hyphens only, e.g. ooty-getaway.',
  help: 'Used in the page address. Changing it breaks old links to this item.',
};
const published: Field = { kind: 'checkbox', name: 'is_published', label: 'Published (visible on the public website)' };
const sortOrder = (name = 'sort_order', label = 'Sort order'): Field => ({ kind: 'number', name, label, integer: true, min: -100000, max: 100000, help: 'Lower numbers appear first.' });
const opts = (...pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));
const iconKey: PipeKey = { key: 'icon', label: 'Icon', pattern: '^[a-z0-9 -]+$', patternMessage: 'Icon must be Font Awesome classes, e.g. "fas fa-user".' };
const iconText: PipeKey[] = [
  iconKey,
  { key: 'text', label: 'Text' },
];
const ICON_HELP = 'One per line: Font Awesome icon | text — e.g. "fas fa-user | 5 Seats".';
const seoFields: Field[] = [
  { kind: 'section', label: 'Search engines (optional)' },
  { kind: 'text', name: 'seo_title', label: 'SEO title', max: 120, nullable: true },
  { kind: 'textarea', name: 'seo_description', label: 'SEO description', max: 320, rows: 2, nullable: true },
  { kind: 'image', name: 'og_image', label: 'Social share image', nullable: true },
];

export interface CollectionDef {
  key: string;
  table: string;
  label: string;
  singular: string;
  titleColumn: string;
  orderColumn: string;
  /** Extra columns shown in the list. */
  listColumns: { column: string; label: string }[];
  publicPath: string;
  imageColumn: string;
  fields: Field[];
  /** Values for a brand-new record (fields not on the form keep their database defaults). */
  defaults: Record<string, unknown>;
}

export const COLLECTIONS: CollectionDef[] = [
  {
    key: 'vehicles',
    table: 'vehicles',
    label: 'Vehicles',
    singular: 'vehicle',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'category_label', label: 'Category' }],
    publicPath: '/vehicles',
    imageColumn: 'image',
    defaults: { is_published: false, sort_order: 100, image_style: 'cutout', category: 'compact', show_on_home: false, home_sort_order: 100 },
    fields: [
      { kind: 'section', label: 'Vehicles page card' },
      { kind: 'text', name: 'name', label: 'Name', required: true, max: 120 },
      slug,
      { kind: 'textarea', name: 'summary', label: 'Description', rows: 3, max: 1000 },
      { kind: 'image', name: 'image', label: 'Image', required: true },
      { kind: 'text', name: 'image_alt', label: 'Image description (alt text)', max: 200 },
      { kind: 'select', name: 'image_style', label: 'Image style', options: opts(['cutout', 'Cut-out PNG on a stage'], ['photo', 'Full photo']) },
      { kind: 'select', name: 'category', label: 'Filter category', options: opts(['compact', 'Compact & Sedan'], ['suv', 'SUV / MUV'], ['group', 'Group travel']) },
      { kind: 'text', name: 'category_label', label: 'Category label on card', max: 80 },
      { kind: 'pipe', name: 'specs', label: 'Spec pills', keys: iconText, help: ICON_HELP },
      { kind: 'lines', name: 'features', label: 'Features (one per line)' },
      { kind: 'number', name: 'seats', label: 'Seats', integer: true, min: 1, max: 100, nullable: true },
      { kind: 'text', name: 'book_label', label: 'WhatsApp button text', max: 80 },
      { kind: 'textarea', name: 'whatsapp_message', label: 'WhatsApp pre-filled message', rows: 2, max: 1000 },
      { kind: 'cta', name: 'secondary_cta', label: 'Second button' },
      sortOrder(),
      published,
      { kind: 'section', label: 'Home page "Our Fleet" tile' },
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on the home page' },
      { kind: 'text', name: 'home_name', label: 'Tile name', max: 120, nullable: true },
      { kind: 'text', name: 'home_seats_label', label: 'Tile seats text', max: 80, nullable: true },
      { kind: 'image', name: 'home_image', label: 'Tile image', nullable: true },
      sortOrder('home_sort_order', 'Home sort order'),
    ],
  },
  {
    key: 'packages',
    table: 'packages',
    label: 'Packages',
    singular: 'package',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [
      { column: 'category_label', label: 'Category' },
      { column: 'duration_label', label: 'Duration' },
    ],
    publicPath: '/packages',
    imageColumn: 'image',
    defaults: { is_published: false, sort_order: 100, show_on_home: false, category: 'hills' },
    fields: [
      { kind: 'section', label: 'Package card' },
      { kind: 'text', name: 'title', label: 'Title', required: true, max: 160 },
      slug,
      { kind: 'textarea', name: 'summary', label: 'Card description', rows: 3, max: 1000 },
      { kind: 'image', name: 'image', label: 'Image', required: true },
      { kind: 'text', name: 'image_alt', label: 'Image description (alt text)', max: 200 },
      { kind: 'select', name: 'category', label: 'Filter category', options: opts(['hills', 'Hill stations'], ['temple', 'Temple tours'], ['coastal', 'Coastal']) },
      { kind: 'text', name: 'category_label', label: 'Category badge', max: 80 },
      { kind: 'text', name: 'duration_label', label: 'Duration badge', max: 80, help: 'e.g. "2 Days / 1 Night"' },
      { kind: 'text', name: 'home_duration_label', label: 'Duration on the home page card (if different)', max: 80, nullable: true },
      { kind: 'pipe', name: 'meta', label: 'Meta items', keys: iconText, help: ICON_HELP },
      {
        kind: 'pipe',
        name: 'chips',
        label: 'Inclusion chips',
        keys: [
          { key: 'kind', label: 'Type', options: ['yes', 'no', 'custom'] },
          { key: 'text', label: 'Text' },
          { ...iconKey, optional: true },
        ],
        help: 'One per line: yes|no|custom | text | (icon, for custom) — e.g. "yes | Hotel", "custom | Custom Stay | fas fa-sliders-h".',
      },
      { kind: 'text', name: 'price_text', label: 'Price text', max: 120 },
      { kind: 'number', name: 'price_amount', label: 'Price amount (INR, optional)', min: 0, max: 10000000, nullable: true },
      { kind: 'textarea', name: 'whatsapp_message', label: 'WhatsApp pre-filled message', rows: 2, max: 1000 },
      { kind: 'text', name: 'enquire_service', label: 'Enquiry form service', max: 120 },
      { kind: 'textarea', name: 'enquire_message', label: 'Enquiry form message', rows: 2, max: 1000 },
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on the home page' },
      sortOrder(),
      published,
      { kind: 'section', label: 'Details (for the package detail page)' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Separate paragraphs with a blank line.' },
      { kind: 'lines', name: 'gallery', label: 'Extra images (one URL per line)', urls: true },
      { kind: 'lines', name: 'inclusions', label: 'Inclusions (one per line)' },
      { kind: 'lines', name: 'exclusions', label: 'Exclusions (one per line)' },
      {
        kind: 'pipe',
        name: 'itinerary',
        label: 'Itinerary',
        keys: [
          { key: 'day', label: 'Day', number: true },
          { key: 'title', label: 'Title' },
          { key: 'description', label: 'Description' },
        ],
        help: 'One day per line: day | title | description.',
      },
      ...seoFields,
    ],
  },
  {
    key: 'services',
    table: 'services',
    label: 'Services',
    singular: 'service',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'tag_label', label: 'Tag' }],
    publicPath: '/services',
    imageColumn: 'image',
    defaults: { is_published: false, sort_order: 100, show_on_home: false, show_on_services_page: true, home_sort_order: 100 },
    fields: [
      { kind: 'section', label: 'Services page card' },
      { kind: 'text', name: 'title', label: 'Title', required: true, max: 160 },
      slug,
      { kind: 'textarea', name: 'summary', label: 'Card description', rows: 3, max: 1000 },
      { kind: 'image', name: 'image', label: 'Image', required: true },
      { kind: 'text', name: 'image_alt', label: 'Image description (alt text)', max: 200 },
      { kind: 'text', name: 'tag_label', label: 'Tag label', max: 80 },
      { kind: 'tags', name: 'categories', label: 'Filter categories', options: opts(['taxi', 'Taxi'], ['tours', 'Tours'], ['group', 'Group travel']) },
      { kind: 'lines', name: 'points', label: 'Bullet points (one per line)' },
      { kind: 'cta', name: 'primary_cta', label: 'Main button' },
      { kind: 'cta', name: 'secondary_cta', label: 'Second button' },
      { kind: 'checkbox', name: 'show_on_services_page', label: 'Show on the Services page' },
      sortOrder(),
      published,
      { kind: 'section', label: 'Home page "Our Services" card' },
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on the home page' },
      { kind: 'text', name: 'home_title', label: 'Card title', max: 160, nullable: true },
      { kind: 'textarea', name: 'home_summary', label: 'Card description', rows: 2, max: 1000, nullable: true },
      { kind: 'image', name: 'home_image', label: 'Card image', nullable: true },
      { kind: 'select', name: 'home_category', label: 'Home filter tab', nullable: true, options: opts(['travels', 'Travels'], ['tours', 'Tours']) },
      { kind: 'url', name: 'home_link', label: 'Card link', nullable: true },
      { kind: 'text', name: 'home_link_label', label: 'Card link text', max: 80, nullable: true },
      sortOrder('home_sort_order', 'Home sort order'),
      { kind: 'section', label: 'Details (for the service detail page)' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Separate paragraphs with a blank line.' },
      { kind: 'lines', name: 'gallery', label: 'Extra images (one URL per line)', urls: true },
      ...seoFields,
    ],
  },
  {
    key: 'gallery',
    table: 'gallery_items',
    label: 'Gallery',
    singular: 'gallery photo',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'category', label: 'Category' }],
    publicPath: '/#gallery',
    imageColumn: 'image',
    defaults: { is_published: false, sort_order: 100, show_in_home_carousel: true },
    fields: [
      { kind: 'image', name: 'image', label: 'Photo', required: true },
      { kind: 'text', name: 'title', label: 'Title', max: 120 },
      { kind: 'textarea', name: 'caption', label: 'Caption', rows: 2, max: 500 },
      { kind: 'text', name: 'category', label: 'Category', max: 80 },
      { kind: 'checkbox', name: 'show_in_home_carousel', label: 'Show in the home page gallery' },
      sortOrder(),
      published,
    ],
  },
  {
    key: 'testimonials',
    table: 'testimonials',
    label: 'Customer reviews',
    singular: 'review',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [
      { column: 'city', label: 'City' },
      { column: 'rating', label: 'Stars' },
    ],
    publicPath: '/#reviews',
    imageColumn: 'avatar',
    defaults: { is_published: false, sort_order: 100, rating: 5 },
    fields: [
      { kind: 'text', name: 'name', label: 'Customer name', required: true, max: 80 },
      { kind: 'text', name: 'city', label: 'City / location', max: 80 },
      { kind: 'number', name: 'rating', label: 'Star rating (1 to 5)', required: true, integer: true, min: 1, max: 5 },
      { kind: 'textarea', name: 'text', label: 'Review text', required: true, rows: 5, max: 1200 },
      { kind: 'image', name: 'avatar', label: 'Photo (optional)', help: 'A small square photo of the customer. Without one, their initial is shown.' },
      sortOrder('sort_order', 'Display order'),
      { kind: 'checkbox', name: 'is_published', label: 'Show on the home page' },
    ],
  },
  {
    key: 'destinations',
    table: 'places',
    label: 'Destinations',
    singular: 'destination',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'kicker', label: 'Caption' }],
    publicPath: '/destinations',
    imageColumn: 'image',
    defaults: { is_published: false, sort_order: 100, is_featured: false, featured_sort_order: 100 },
    fields: [
      { kind: 'section', label: 'Destinations page card' },
      { kind: 'text', name: 'name', label: 'Name', required: true, max: 120 },
      slug,
      { kind: 'text', name: 'kicker', label: 'Caption above the name', max: 160 },
      { kind: 'textarea', name: 'summary', label: 'Card description', rows: 3, max: 1000 },
      { kind: 'image', name: 'image', label: 'Image', required: true },
      { kind: 'text', name: 'image_alt', label: 'Image description (alt text)', max: 200 },
      { kind: 'tags', name: 'categories', label: 'Filter categories', options: opts(['hills', 'Hill stations'], ['sacred', 'Sacred sites'], ['coastal', 'Coastal']) },
      { kind: 'cta', name: 'primary_cta', label: 'Main button' },
      { kind: 'cta', name: 'secondary_cta', label: 'Second button' },
      sortOrder(),
      published,
      { kind: 'section', label: 'Home page collage' },
      { kind: 'checkbox', name: 'is_featured', label: 'Feature on the home page' },
      { kind: 'text', name: 'tagline', label: 'Collage subtitle', max: 160 },
      sortOrder('featured_sort_order', 'Home sort order'),
      { kind: 'section', label: 'Details (for the destination detail page)' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Separate paragraphs with a blank line.' },
      { kind: 'lines', name: 'gallery', label: 'Extra images (one URL per line)', urls: true },
      ...seoFields,
    ],
  },
];

export function getCollection(key: string): CollectionDef | undefined {
  return COLLECTIONS.find((c) => c.key === key);
}

// ---------------------------------------------------------------------------------------------
// Singletons
// ---------------------------------------------------------------------------------------------
// The Home hero has its own editor (components/admin/HeroEditor.tsx); its rules are in lib/hero.ts.

export const ANNOUNCEMENT_FIELDS: Field[] = [
  { kind: 'checkbox', name: 'is_active', label: 'Show the announcement bar' },
  { kind: 'textarea', name: 'text', label: 'Message', rows: 2, max: 300 },
  { kind: 'url', name: 'link_url', label: 'Link (optional)', nullable: true },
  { kind: 'text', name: 'link_text', label: 'Link text', max: 60, nullable: true, help: 'Defaults to "Learn more".' },
  { kind: 'checkbox', name: 'link_new_tab', label: 'Open the link in a new tab' },
  { kind: 'section', label: 'Colours', help: 'The text must stay easy to read: the contrast must be at least 4.5 : 1.' },
  { kind: 'color', name: 'bg_color', label: 'Background colour' },
  { kind: 'color', name: 'text_color', label: 'Text colour' },
  { kind: 'section', label: 'Schedule (optional)', help: 'Outside these dates the bar is hidden and the header moves up.' },
  { kind: 'datetime', name: 'starts_at', label: 'Start showing at (India time)' },
  { kind: 'datetime', name: 'ends_at', label: 'Stop showing at (India time)' },
];

export const CONTACT_INFO_FIELDS: Field[] = [
  { kind: 'section', label: 'Phone, WhatsApp & email' },
  {
    kind: 'pipe',
    name: 'phones',
    label: 'Phone numbers',
    required: true,
    keys: [
      { key: 'display', label: 'Shown as' },
      { key: 'tel', label: 'Dial number', pattern: '^\\+?[0-9]{6,15}$', patternMessage: 'Dial number: digits only, optionally starting with +, e.g. +918940262025.' },
    ],
    help: 'One per line: shown as | number to dial — e.g. "+91 89402 62025 | +918940262025". The first two appear in the header.',
  },
  { kind: 'text', name: 'whatsapp_number', label: 'WhatsApp number', required: true, max: 20, pattern: '^[1-9][0-9]{7,14}$', patternMessage: 'Digits only, with country code, e.g. 918940262025.' },
  { kind: 'email', name: 'email', label: 'Email', required: true },
  { kind: 'section', label: 'Address & hours' },
  { kind: 'text', name: 'address_line1', label: 'Address line 1', required: true, max: 200 },
  { kind: 'text', name: 'address_line2', label: 'Address line 2', required: true, max: 200 },
  { kind: 'text', name: 'address_line3', label: 'Address line 3', required: true, max: 200 },
  { kind: 'text', name: 'hours_text', label: 'Working hours', max: 200 },
  { kind: 'section', label: 'For search engines (structured address)' },
  { kind: 'text', name: 'street_address', label: 'Street address', max: 200 },
  { kind: 'text', name: 'locality', label: 'City', max: 100 },
  { kind: 'text', name: 'region', label: 'State', max: 100 },
  { kind: 'text', name: 'postal_code', label: 'PIN code', max: 20 },
  { kind: 'text', name: 'country_code', label: 'Country code', max: 2, pattern: '^[A-Z]{2}$', patternMessage: 'Two capital letters, e.g. IN.' },
  { kind: 'text', name: 'opening_hours', label: 'Opening hours (schema.org format)', max: 100, help: 'e.g. "Mo-Su 00:00-23:59"' },
  { kind: 'section', label: 'Map' },
  { kind: 'url', name: 'map_embed_url', label: 'Google Maps embed URL', hosts: ['maps.google.com', 'www.google.com'] },
  { kind: 'url', name: 'map_link_url', label: 'Google Maps link' },
  { kind: 'section', label: 'Social links', help: 'Leave empty to keep the icon without a link.' },
  { kind: 'url', name: 'social.instagram', label: 'Instagram' },
  { kind: 'url', name: 'social.facebook', label: 'Facebook' },
  { kind: 'url', name: 'social.tripo', label: 'TripO' },
];

const twoCtas = (prefix: string): Field[] => [
  { kind: 'cta', name: `${prefix}.actions.0`, label: 'First button', required: true },
  { kind: 'cta', name: `${prefix}.actions.1`, label: 'Second button', required: true },
];

export const CONTACT_PAGE_FIELDS: Field[] = [
  { kind: 'section', label: 'Contact page — top section' },
  { kind: 'text', name: 'hero.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'hero.title', label: 'Title', max: 200, help: 'Wrap words in *asterisks* for the gold accent.' },
  { kind: 'textarea', name: 'hero.description', label: 'Description', rows: 3, max: 800 },
  { kind: 'section', label: 'Contact details block' },
  { kind: 'text', name: 'info.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'info.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'info.lead', label: 'Intro', rows: 2, max: 600 },
  { kind: 'section', label: 'Enquiry form' },
  { kind: 'text', name: 'form.title', label: 'Form title', max: 200 },
  { kind: 'textarea', name: 'form.subtitle', label: 'Form subtitle', rows: 2, max: 600 },
  { kind: 'lines', name: 'form.services', label: 'Service options (one per line)', required: true, max: 120 },
  { kind: 'section', label: 'Map block' },
  { kind: 'text', name: 'map.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'map.title', label: 'Title', max: 200 },
  { kind: 'text', name: 'map.map_title', label: 'Map description (for screen readers)', max: 300 },
  { kind: 'section', label: 'Bottom call-to-action band' },
  { kind: 'text', name: 'cta.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'cta.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'cta.text', label: 'Text', rows: 2, max: 600 },
  ...twoCtas('cta'),
];

const titled: PipeKey[] = [
  iconKey,
  { key: 'title', label: 'Title' },
  { key: 'text', label: 'Text' },
];

export const ABOUT_PAGE_FIELDS: Field[] = [
  { kind: 'section', label: 'About page — banner texts and intro (the banner image is edited above)' },
  { kind: 'text', name: 'hero.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'hero.title', label: 'Title', max: 200, help: 'Wrap words in *asterisks* for the gold accent.' },
  { kind: 'textarea', name: 'hero.description', label: 'Description', rows: 3, max: 800 },
  ...twoCtas('hero'),
  { kind: 'pipe', name: 'hero.meta', label: 'Highlights', keys: iconText, help: ICON_HELP },
  { kind: 'image', name: 'hero.image', label: 'Main image' },
  { kind: 'text', name: 'hero.image_alt', label: 'Main image description', max: 200 },
  { kind: 'image', name: 'hero.inset_image', label: 'Small image' },
  { kind: 'text', name: 'hero.inset_image_alt', label: 'Small image description', max: 200 },
  { kind: 'text', name: 'hero.badge_title', label: 'Badge line 1', max: 120 },
  { kind: 'text', name: 'hero.badge_subtitle', label: 'Badge line 2', max: 200 },
  { kind: 'section', label: 'Our story' },
  { kind: 'image', name: 'story.image', label: 'Image' },
  { kind: 'text', name: 'story.image_alt', label: 'Image description', max: 200 },
  { kind: 'text', name: 'story.pill_title', label: 'Image label', max: 80 },
  { kind: 'text', name: 'story.pill_subtitle', label: 'Image label subtitle', max: 120 },
  { kind: 'text', name: 'story.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'story.title', label: 'Title', max: 200 },
  { kind: 'lines', name: 'story.paragraphs', label: 'Paragraphs (one per line)', max: 3000 },
  ...twoCtas('story'),
  { kind: 'section', label: 'Vision & mission' },
  { kind: 'text', name: 'purpose.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'purpose.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'purpose.lead', label: 'Intro', rows: 2, max: 600 },
  { kind: 'pipe', name: 'purpose.panels', label: 'Panels', keys: titled, help: 'One per line: icon | title | text.' },
  { kind: 'section', label: 'Why choose us' },
  { kind: 'text', name: 'why.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'why.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'why.lead', label: 'Intro', rows: 2, max: 600 },
  { kind: 'pipe', name: 'why.pillars', label: 'Reason cards', keys: titled, help: 'One per line: icon | title | text.' },
  {
    kind: 'pipe',
    name: 'why.commitments',
    label: 'Commitments',
    keys: [
      { key: 'kicker', label: 'Kicker' },
      { key: 'title', label: 'Title' },
      { key: 'text', label: 'Text' },
    ],
    help: 'One per line: kicker | title | text.',
  },
  { kind: 'section', label: 'Bottom call-to-action band' },
  { kind: 'text', name: 'cta.eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'text', name: 'cta.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'cta.text', label: 'Text', rows: 2, max: 600, help: '{phone} is replaced by the first phone number.' },
  ...twoCtas('cta'),
];

export const HOME_ABOUT_FIELDS: Field[] = [
  { kind: 'image', name: 'image', label: 'Image' },
  { kind: 'text', name: 'image_alt', label: 'Image description', max: 200 },
  { kind: 'text', name: 'eyebrow', label: 'Eyebrow', max: 120 },
  { kind: 'textarea', name: 'heading', label: 'Heading', rows: 2, max: 200, help: 'A new line becomes a line break.' },
  { kind: 'lines', name: 'paragraphs', label: 'Paragraphs (one per line)', max: 3000 },
  { kind: 'pipe', name: 'pillars', label: 'Highlights', keys: iconText, help: ICON_HELP },
  { kind: 'text', name: 'link_label', label: 'Link text', max: 60 },
];

export const STATS_FIELDS: Field[] = [
  {
    kind: 'pipe',
    name: 'items',
    label: 'Statistics',
    required: true,
    keys: [
      { key: 'value', label: 'Number', number: true },
      { key: 'suffix', label: 'Suffix', optional: true },
      { key: 'label', label: 'Label' },
    ],
    help: 'One per line: number | suffix | label — e.g. "120 | + | Cities Covered". Shown on the home and About pages.',
  },
];

/** page_content documents the CMS edits, by key. Stats are stored as a bare array. */
export const PAGE_DOCS = {
  about: { label: 'About page', fields: ABOUT_PAGE_FIELDS },
  home_about: { label: 'Home page "About us" block', fields: HOME_ABOUT_FIELDS },
  stats: { label: 'Statistics strip', fields: STATS_FIELDS },
  contact: { label: 'Contact page texts', fields: CONTACT_PAGE_FIELDS },
} as const;
export type PageDocKey = keyof typeof PAGE_DOCS;
