/**
 * What the CMS edits. Each collection maps to one Supabase table (supabase/migrations); each
 * singleton to a one-row table or a page_content JSON document. Field names are the real column
 * names / JSON paths, so nothing here invents storage.
 */
import type { Field, Option, PipeKey } from './fields';
import { VEHICLE_TYPES } from './auto-fill';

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

// Shared fields of the simplified add/edit forms (values not asked for: lib/admin/auto-fill.ts).
/** The published switch. New items start hidden (CollectionDef.defaults). */
const showOnWebsite: Field = { kind: 'checkbox', name: 'is_published', label: 'Show on website', help: 'Turn on when it is ready. While off, the item is saved but hidden from visitors.' };
/** Heading between the required fields and the optional ones. */
const moreDetails: Field = { kind: 'section', label: 'More details (optional)' };
const photo = (help = 'A clear, wide photo works best.'): Field => ({ kind: 'image', name: 'image', label: 'Photo', required: true, requiredMessage: 'Please add a photo', help });
const morePhotos = (help: string): Field => ({ kind: 'images', name: 'gallery', label: 'More photos', help });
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
  /** New records get a unique slug made from this column (the slug never changes on edit). */
  slugFrom?: string;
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
    slugFrom: 'name',
    table: 'vehicles',
    label: 'Vehicles',
    singular: 'vehicle',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'category_label', label: 'Category' }],
    publicPath: '/vehicles',
    imageColumn: 'image',
    defaults: { is_published: false, image_style: 'cutout', show_on_home: false },
    // Filled in on save: slug, image description, filter group, seat pill, WhatsApp texts, the
    // "Book Form" button, home tile seats text and order (auto-fill.ts). The home tile uses the
    // vehicle's own name and photo.
    fields: [
      { kind: 'text', name: 'name', label: 'Name', required: true, requiredMessage: 'Please add a name', max: 120, placeholder: 'e.g. Toyota Innova Crysta' },
      photo('A side or front view of the vehicle. A cut-out image (PNG) or a photo both work.'),
      { kind: 'number', name: 'seats', label: 'Seats', required: true, requiredMessage: 'Please add the number of seats', integer: true, min: 1, max: 100, help: 'Number of passenger seats, e.g. 7.' },
      {
        kind: 'select',
        name: 'category_label',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose a category',
        keepCurrent: true,
        prompt: 'Choose a category',
        options: VEHICLE_TYPES.map((t) => ({ value: t.label, label: t.label })),
        help: 'Decides which tab the vehicle is listed under on the Vehicles page.',
      },
      moreDetails,
      { kind: 'textarea', name: 'summary', label: 'Short description', rows: 3, max: 1000, help: 'One or two sentences shown on the vehicle card.' },
      { kind: 'list', name: 'features', label: 'Features', addLabel: 'Add a feature', max: 200, help: 'For example: Air-conditioned, Music system, Extra luggage space.' },
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on home page', help: 'Also shows this vehicle in the “Our Fleet” section of the home page, with its name and photo.' },
      showOnWebsite,
    ],
  },
  {
    key: 'packages',
    slugFrom: 'title',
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
    defaults: { is_published: false, show_on_home: false },
    // Filled in on save: slug, image description, category badge, the two highlights on the card,
    // WhatsApp and enquiry texts, order (auto-fill.ts). SEO title, description and share image
    // are built from the title, short description and photo when the page is shown.
    fields: [
      { kind: 'text', name: 'title', label: 'Title', required: true, requiredMessage: 'Please add a title', max: 160, placeholder: 'e.g. Ooty Getaway' },
      photo('The main photo, shown on the card and at the top of the package page.'),
      { kind: 'text', name: 'duration_label', label: 'Duration', required: true, requiredMessage: 'Please add the duration', max: 80, placeholder: 'e.g. 2 Days / 1 Night' },
      {
        kind: 'select',
        name: 'category',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose a category',
        prompt: 'Choose a category',
        options: opts(['hills', 'Hill stations'], ['temple', 'Temple & heritage'], ['coastal', 'Coastal & city']),
        help: 'Decides which tab the package is listed under on the Packages page.',
      },
      { kind: 'text', name: 'price_text', label: 'Price', required: true, requiredMessage: 'Please add a price, or write "On request"', max: 120, placeholder: 'e.g. From Rs. 4,500 or On request' },
      moreDetails,
      { kind: 'textarea', name: 'summary', label: 'Short description', rows: 3, max: 1000, help: 'Two or three lines shown on the package card.' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Shown on the package page. Leave an empty line between paragraphs.' },
      { kind: 'list', name: 'inclusions', label: 'What is included', addLabel: 'Add an item', max: 200, help: 'For example: Hotel stay, Breakfast, AC vehicle with driver.' },
      { kind: 'list', name: 'exclusions', label: 'What is not included', addLabel: 'Add an item', max: 200, help: 'For example: Entry tickets, Lunch and dinner.' },
      {
        kind: 'rows',
        name: 'itinerary',
        label: 'Day-wise plan',
        addLabel: 'Add a day',
        keys: [
          { key: 'day', label: 'Day', number: true, narrow: true },
          { key: 'title', label: 'Title', placeholder: 'e.g. Trichy to Ooty' },
          { key: 'description', label: 'What happens this day', optional: true, multiline: true },
        ],
      },
      morePhotos('Extra photos shown on the package page, below the main photo.'),
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on home page', help: 'Also shows this package in “Curated Travel Packages” on the home page.' },
      showOnWebsite,
    ],
  },
  {
    key: 'services',
    slugFrom: 'title',
    table: 'services',
    label: 'Services',
    singular: 'service',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'tag_label', label: 'Tag' }],
    publicPath: '/services',
    imageColumn: 'image',
    defaults: { is_published: false, show_on_home: false, show_on_services_page: true, home_sort_order: 100 },
    // Filled in on save: slug, image description, the tag on the card, the "Book Now" and
    // "Enquire" buttons, order (auto-fill.ts). The home page cards keep their own settings.
    fields: [
      { kind: 'text', name: 'title', label: 'Title', required: true, requiredMessage: 'Please add a title', max: 160, placeholder: 'e.g. Airport Transfers' },
      photo(),
      { kind: 'textarea', name: 'summary', label: 'Short description', required: true, requiredMessage: 'Please add a short description', rows: 3, max: 1000, help: 'Two or three lines shown on the service card.' },
      {
        kind: 'tags',
        name: 'categories',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose at least one category',
        options: opts(['taxi', 'Taxi'], ['tours', 'Tours'], ['group', 'Group travel']),
        help: 'Decides which filter shows this service on the Services page. You can tick more than one.',
      },
      moreDetails,
      { kind: 'list', name: 'points', label: 'Key points', addLabel: 'Add a point', max: 200, help: 'Short points shown with a tick on the card, e.g. "24/7 airport pickups".' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Saved with the service for later use: the website has no separate page for each service yet.' },
      morePhotos('Saved with the service for later use: the website has no separate page for each service yet.'),
      showOnWebsite,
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
    defaults: { is_published: false, show_in_home_carousel: false },
    // Filled in on save: order (last). The category is not shown on the website: it stays as stored.
    fields: [
      photo('Any shape works: the Gallery page shows the whole photo.'),
      moreDetails,
      { kind: 'text', name: 'title', label: 'Title', max: 120, placeholder: 'e.g. Ooty lake', help: 'Shown on the photo.' },
      { kind: 'textarea', name: 'caption', label: 'Caption', rows: 2, max: 500, help: 'A longer description, shown when a visitor opens the photo.' },
      { kind: 'checkbox', name: 'show_in_home_carousel', label: 'Featured on home page', help: 'Also shows this photo in the home page gallery. The Gallery page shows every photo that is on the website.' },
      showOnWebsite,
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
    defaults: { is_published: false, rating: 5 },
    // Filled in on save: order (last).
    fields: [
      { kind: 'text', name: 'name', label: 'Customer name', required: true, requiredMessage: "Please add the customer's name", max: 80 },
      { kind: 'number', name: 'rating', label: 'Stars (1 to 5)', required: true, requiredMessage: 'Please add a star rating from 1 to 5', integer: true, min: 1, max: 5 },
      { kind: 'textarea', name: 'text', label: 'Review', required: true, requiredMessage: 'Please add the review text', rows: 5, max: 1200 },
      moreDetails,
      { kind: 'text', name: 'city', label: 'City', max: 80, placeholder: 'e.g. Chennai' },
      { kind: 'image', name: 'avatar', label: 'Photo of the customer', help: 'A small square photo. Without one, the first letter of their name is shown.' },
      { ...showOnWebsite, help: 'Shown in “What Our Customers Say” on the home page.' },
    ],
  },
  {
    key: 'destinations',
    slugFrom: 'name',
    table: 'places',
    label: 'Destinations',
    singular: 'destination',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'kicker', label: 'Caption' }],
    publicPath: '/destinations',
    imageColumn: 'image',
    defaults: { is_published: false, is_featured: false },
    // Filled in on save: slug, image description, the home collage subtitle (from the caption),
    // the "View Packages" and "Enquire" buttons, orders (auto-fill.ts).
    fields: [
      { kind: 'text', name: 'name', label: 'Name', required: true, requiredMessage: 'Please add a name', max: 120, placeholder: 'e.g. Yercaud' },
      photo(),
      { kind: 'textarea', name: 'summary', label: 'Short description', required: true, requiredMessage: 'Please add a short description', rows: 3, max: 1000, help: 'Two or three lines shown on the destination card.' },
      {
        kind: 'tags',
        name: 'categories',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose at least one category',
        options: opts(['hills', 'Hill stations'], ['sacred', 'Temples & heritage'], ['coastal', 'Coastal & cities']),
        help: 'Decides which filter shows this place on the Destinations page. You can tick more than one.',
      },
      moreDetails,
      { kind: 'text', name: 'kicker', label: 'Caption', max: 160, placeholder: 'e.g. Queen of Hills • Nilgiris', help: 'A short line shown above the name. The part before “•” is also shown on the home page.' },
      { kind: 'checkbox', name: 'is_featured', label: 'Featured place', help: 'Shows this place in “Top Destinations” on the home page and first on the Destinations page.' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Saved with the destination for later use: the website has no separate page for each destination yet.' },
      morePhotos('Saved with the destination for later use: the website has no separate page for each destination yet.'),
      showOnWebsite,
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

// The top section's texts (eyebrow, heading, description) are edited in the Page hero card.
export const CONTACT_PAGE_FIELDS: Field[] = [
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
  // The banner's image and texts, its buttons and the highlights row are edited in the Page hero card.
  { kind: 'section', label: 'About page — other hero images and badge' },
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
