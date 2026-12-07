/**
 * Shared page shell: <head>, header, mobile menu, enquiry modal, footer, floating tabs.
 * Markup is a 1:1 port of the approved pages (baseline c34e7a9). The Home page differs from the
 * inner pages in a few places (stylesheet set, footer quick links, plain-text footer email);
 * those differences are reproduced via `variant` so nothing shifts.
 */
import type { AnnouncementBar, ContactInfo, SeoMeta } from '@/content/types';
import { html, raw, safeUrl, jsonScript, type SafeHtml } from './html';
import { waLink } from '@/lib/whatsapp';
import { isAnnouncementLive } from '@/lib/hero';
import { absoluteUrl } from '@/lib/site';

export type NavKey = 'home' | 'about' | 'services' | 'packages' | 'destinations' | 'gallery' | 'vehicles' | 'contact' | 'none';

export interface LayoutOptions {
  variant: 'home' | 'inner';
  active: NavKey;
  seo: SeoMeta;
  path: string;
  contact: ContactInfo;
  announcement: AnnouncementBar | null;
  main: SafeHtml;
  /** Extra JSON-LD objects for this page (the TravelAgency block is always included). */
  jsonLd?: object[];
  /** Enquiry modal service options; defaults to the 6 used on most pages. */
  enquiryServices?: string[];
  /** Scripts loaded at the end of <body>. Defaults: home → /js/home.js, inner → /js/pages.js */
  scripts?: string[];
  /** Extra SafeHtml inserted right before the scripts (e.g. JSON data blocks). */
  beforeScripts?: SafeHtml;
  noindex?: boolean;
}

export const DEFAULT_ENQUIRY_SERVICES = [
  'Airport Transfer',
  'One Way Taxi',
  'Outstation Trip',
  'Temple Tour',
  'South India Tour Package',
  'Tourist Bus Booking',
];

/** Bumped when public CSS/JS change, so browsers fetch the new file. */
const ASSET_VERSION = '11';
const v = (path: string) => `${path}?v=${ASSET_VERSION}`;

function travelAgencyJsonLd(c: ContactInfo) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TravelAgency',
    name: 'Kumaran Elite Travels',
    url: absoluteUrl('/'),
    logo: absoluteUrl('/assets/kumaran_logo.png'),
    image: absoluteUrl('/assets/kumaran_logo.png'),
    telephone: c.phones[0]?.display ?? '',
    email: c.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: c.street_address,
      addressLocality: c.locality,
      addressRegion: c.region,
      postalCode: c.postal_code,
      addressCountry: c.country_code,
    },
    priceRange: 'Rs',
    openingHours: c.opening_hours,
    sameAs: Object.values(c.social ?? {}).filter((u): u is string => Boolean(u)),
  };
}

function renderHead(o: LayoutOptions) {
  const s = o.seo;
  const canonical = absoluteUrl(o.path);
  const ogImage = absoluteUrl(s.og_image || '/assets/kumaran_logo.png');
  const styles =
    o.variant === 'home' ? ['/css/style.css', '/css/home.css'] : ['/css/home.css', '/css/pages.css'];
  const ld = [travelAgencyJsonLd(o.contact), ...(o.jsonLd ?? [])];
  return html`<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" href="/assets/kumaran_logo.png" type="image/png">
  <title>${s.title}</title>
  <meta name="description" content="${s.description}">
${s.keywords ? html`  <meta name="keywords" content="${s.keywords}">` : ''}
  <meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow'}">
  <meta name="author" content="Kumaran Elite Travels">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${s.og_title || s.title}">
  <meta property="og:description" content="${s.og_description || s.description}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:site_name" content="Kumaran Elite Travels">
  <meta property="og:locale" content="en_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${s.og_title || s.title}">
  <meta name="twitter:description" content="${s.og_description || s.description}">
  <meta name="twitter:image" content="${ogImage}">
${ld.map((obj) => html`  <script type="application/ld+json">${jsonScript(obj)}</script>`)}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
  <link
    href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap"
    rel="stylesheet">
${styles.map((href) => html`  <link rel="stylesheet" href="${v(href)}">`)}
  <link rel="stylesheet" href="${v('/css/site-extras.css')}">
</head>`;
}

/** Short stable id of a message, so dismissing it does not hide a later, different message. */
function messageKey(a: AnnouncementBar): string {
  let h = 5381;
  for (const ch of `${a.text}|${a.link_url ?? ''}`) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/**
 * Announcement bar (CMS: Announcement bar). Rendered on the server only while it is switched on
 * and inside its dates; otherwise nothing is output, so the header moves up. A visitor can
 * dismiss it for the browser session; the inline script removes a dismissed bar before first
 * paint, so it never flashes.
 */
export function renderAnnouncement(a: AnnouncementBar | null) {
  if (!isAnnouncementLive(a)) return '';
  const link = a.link_url
    ? html` <a href="${safeUrl(a.link_url)}"${a.link_new_tab ? html` target="_blank" rel="noopener noreferrer"` : ''}>${a.link_text || 'Learn more'}${
        a.link_new_tab ? html`<span class="ket-sr-only"> (opens in a new tab)</span>` : ''
      }</a>`
    : '';
  return html`<div class="ket-announcement" id="ketAnnouncement" role="region" aria-label="Announcement" data-key="${messageKey(a)}" style="--ann-bg: ${a.bg_color}; --ann-fg: ${a.text_color}">
    <p>${a.text}${link}</p>
    <button type="button" class="ket-announcement-close" id="ketAnnouncementClose" aria-label="Dismiss announcement"><span aria-hidden="true">&#x2715;</span></button>
  </div>
  ${raw(
    "<script>try{var b=document.getElementById('ketAnnouncement');if(b&&sessionStorage.getItem('ket-ann-dismissed')===b.getAttribute('data-key')){b.remove();document.body.classList.remove('has-announcement');}}catch(e){}</script>",
  )}
`;
}

function navLink(href: string, label: string, key: NavKey, active: NavKey) {
  return key === active ? html`<a href="${href}" class="active" aria-current="page">${label}</a>` : html`<a href="${href}">${label}</a>`;
}

function mobileLink(href: string, label: string, key: NavKey, active: NavKey) {
  return key === active ? html`<a href="${href}" aria-current="page">${label}</a>` : html`<a href="${href}">${label}</a>`;
}

function renderHeader(o: LayoutOptions) {
  const a = o.active;
  const servicesLink =
    a === 'services'
      ? html`<a href="/services" class="active" aria-current="page">Services <svg class="dropdown-arrow" viewBox="0 0 24 24">`
      : html`<a href="/services">Services <svg class="dropdown-arrow" viewBox="0 0 24 24">`;
  return html`  <!-- NAVIGATION HEADER -->
  <nav class="home-nav" id="homeNav">
    <a href="/" class="nav-logo">
      <img src="/assets/kumaran_logo.png" alt="Kumaran Elite Travels Logo" width="46" height="46">
      <div class="nav-logo-text">
        <div class="brand">Kumaran Elite Travels</div>
        <div class="sub">Tours and Travels</div>
      </div>
    </a>
    <div class="home-nav-links">
      ${navLink('/', 'Home', 'home', a)}
      ${navLink('/about', 'About Us', 'about', a)}
      <div class="nav-dropdown">
        ${servicesLink}
            <path d="M7 10l5 5 5-5z" fill="currentColor" />
          </svg></a>
        <div class="dropdown-menu">
          <a href="/services">All Services</a>
          <a href="/booking?service=airport">Airport Transfers</a>
          <a href="/booking?service=oneway">One Way Taxi</a>
          <a href="/booking?service=outstation">Outstation Trips</a>
          <a href="/packages">Tour Packages</a>
          <a href="/vehicles">Tempo &amp; Bus Booking</a>
        </div>
      </div>
      ${navLink('/packages', 'Packages', 'packages', a)}
      ${navLink('/destinations', 'Destinations', 'destinations', a)}
      ${navLink('/gallery', 'Gallery', 'gallery', a)}
      ${navLink('/vehicles', 'Vehicles', 'vehicles', a)}
      ${navLink('/contact', 'Contact', 'contact', a)}
    </div>
    <button type="button" class="home-hamburger" id="homeHamburger" aria-label="Open menu"
      aria-controls="homeMobileMenu" aria-expanded="false"><span></span><span></span><span></span></button>
  </nav>

  <!-- Mobile Menu -->
  <div class="home-mobile-menu" id="homeMobileMenu" role="dialog" aria-modal="true" aria-label="Site menu">
    <button type="button" class="close-menu" id="homeCloseMenu" aria-label="Close menu">&#x2715;</button>
    ${mobileLink('/', 'Home', 'home', a)}
    ${mobileLink('/about', 'About Us', 'about', a)}
    ${mobileLink('/services', 'Services', 'services', a)}
    ${mobileLink('/packages', 'Packages', 'packages', a)}
    ${mobileLink('/destinations', 'Destinations', 'destinations', a)}
    ${mobileLink('/gallery', 'Gallery', 'gallery', a)}
    ${mobileLink('/vehicles', 'Vehicles', 'vehicles', a)}
    ${mobileLink('/contact', 'Contact', 'contact', a)}
  </div>
`;
}

function renderEnquiryModal(o: LayoutOptions) {
  const services = o.enquiryServices ?? DEFAULT_ENQUIRY_SERVICES;
  return html`
  <!-- ENQUIRY MODAL -->
  <div class="enquiry-modal-backdrop" id="enquiryModalBackdrop" role="dialog" aria-modal="true"
    aria-label="Enquiry Form">
    <div class="enquiry-modal">
      <button class="enquiry-modal-close" id="enquiryModalClose" aria-label="Close">&#x2715;</button>
      <div class="enquiry-modal-header">
        <h3>Plan Your Journey</h3>
        <p>Fill in your details and we will get back to you shortly.</p>
      </div>
      <form class="enquiry-form" id="enquiryForm">
        <div class="eq-field"><label for="eq-name">Your Name</label><input type="text" id="eq-name"
            placeholder="e.g. Rajesh Kumar" required autocomplete="name" maxlength="100"></div>
        <div class="eq-field"><label for="eq-phone">Phone Number</label><input type="tel" id="eq-phone"
            placeholder="+91 98765 43210" required autocomplete="tel" maxlength="20"></div>
        <div class="eq-field"><label for="eq-service">Service Required</label>
          <select id="eq-service">
            <option value="">Select a service</option>
${services.map((s) => html`            <option>${s}</option>`)}
          </select>
        </div>
        <div class="eq-field"><label for="eq-msg">Message (optional)</label><textarea id="eq-msg" rows="3"
            placeholder="Tell us about your travel plans..." maxlength="1000"></textarea></div>
        <div class="eq-actions">
          <button type="submit" class="eq-submit" id="eqSubmitBtn"><i class="fas fa-paper-plane"></i> Send
            Enquiry</button>
          <a href="${waLink(o.contact.whatsapp_number, 'Hi Kumaran Elite Travels, I would like to enquire.')}"
            target="_blank" rel="noopener noreferrer" class="eq-whatsapp"><i class="fab fa-whatsapp"></i> WhatsApp Us</a>
        </div>
      </form>
    </div>
  </div>
`;
}

function socialHref(url: string | undefined) {
  return url && url.trim() ? html`href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer"` : raw('href="#"');
}

function renderFooter(o: LayoutOptions) {
  const c = o.contact;
  const quickLinks =
    o.variant === 'home'
      ? [
          ['#home', 'Home'],
          ['/services', 'Services'],
          ['/destinations', 'Destinations'],
          ['/vehicles', 'Our Fleet'],
          ['/about', 'About Us'],
          ['/contact', 'Contact'],
        ]
      : [
          ['/', 'Home'],
          ['/about', 'About Us'],
          ['/services', 'Services'],
          ['/packages', 'Packages'],
          ['/destinations', 'Destinations'],
          ['/vehicles', 'Our Fleet'],
          ['/contact', 'Contact'],
        ];
  const emailHtml =
    o.variant === 'home'
      ? html`${c.email}`
      : html`<a href="mailto:${c.email}" class="ket-inherit">${c.email}</a>`;
  return html`
  <!-- FOOTER -->
  <footer id="contact">
    <div class="footer-inner">
      <div class="footer-grid">
        <div class="footer-brand">
          <div class="footer-logo">
            <img src="/assets/kumaran_logo.png" alt="Kumaran Elite Travels" height="80" width="80" loading="lazy">
            <div class="footer-logo-text">
              <div class="brand">Kumaran Elite Travels</div>
              <div class="sub">Premium Travel, Trichy</div>
            </div>
          </div>
          <p class="footer-desc">Trichy's most trusted taxi and travel partner. Committed to premium, safe journeys since 2012.</p>
          <div class="footer-social" aria-label="Social Media Links">
            <a href="${waLink(c.whatsapp_number)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" class="footer-social-btn"><i
                class="fab fa-whatsapp" aria-hidden="true"></i></a>
            <a ${socialHref(c.social?.instagram)} aria-label="Instagram" class="footer-social-btn" data-social="instagram"><i
                class="fab fa-instagram" aria-hidden="true"></i></a>
            <a ${socialHref(c.social?.tripo)} aria-label="TripO" class="footer-social-btn footer-social-tripo" data-social="tripo"><img
                src="/assets/kumaran_logo.png" alt="TripO" class="footer-social-img"></a>
            <a ${socialHref(c.social?.facebook)} aria-label="Facebook" class="footer-social-btn" data-social="facebook"><i
                class="fab fa-facebook-f" aria-hidden="true"></i></a>
          </div>
        </div>
        <div class="footer-col">
          <h4>Quick Links</h4>
          <ul>
${quickLinks.map(([href, label]) => html`            <li><a href="${href}">${label}</a></li>`)}
          </ul>
        </div>
        <div class="footer-col">
          <h4>Our Services</h4>
          <ul>
            <li><a href="/booking?service=airport">Airport Transfers</a></li>
            <li><a href="/booking?service=oneway">One Way Taxi</a></li>
            <li><a href="/booking?service=outstation">Outstation Trips</a></li>
            <li><a href="/packages">Temple Tours</a></li>
            <li><a href="/packages">Tour Packages</a></li>
            <li><a href="/vehicles">Tourist Bus Booking</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Contact Us</h4>
${c.phones.map(
  (p) => html`          <div class="contact-item"><span class="contact-icon"><i class="fas fa-phone"></i></span><span
              class="contact-text"><a href="tel:${p.tel}" class="ket-inherit">${p.display}</a></span></div>`,
)}
          <div class="contact-item"><span class="contact-icon"><i class="fas fa-message"></i></span><span
              class="contact-text">${emailHtml}</span></div>
          <div class="contact-item"><span class="contact-icon"><i class="fas fa-location-arrow"></i></span><span
              class="contact-text">${c.address_line1}<br>${c.address_line2}<br>${c.address_line3}</span></div>
        </div>
      </div>
      <div class="footer-bottom">
        <div class="footer-copy">&copy; <span id="year">${new Date().getFullYear()}</span> <span>Kumaran Elite Travels</span>. All rights reserved. Made with MID Technologies</div>
      </div>
    </div>
  </footer>

  <!-- Sticky Floating Enquiry Now Tab -->
  <button type="button" class="enquiry-side-tab" id="enquirySideTab" aria-label="Open Enquiry Form">
    <i class="fas fa-paper-plane enquiry-tab-icon" aria-hidden="true"></i>
    <span>Enquiry Now</span>
  </button>

  <!-- Sticky Floating WhatsApp Tab -->
  <a href="${waLink(c.whatsapp_number)}" target="_blank" rel="noopener noreferrer" class="whatsapp-floating-tab"
    id="whatsappFloatingTab" aria-label="Chat on WhatsApp">
    <i class="fab fa-whatsapp" aria-hidden="true"></i>
    <span class="whatsapp-tab-text">Chat on WhatsApp</span>
  </a>

  <button id="backToTop" class="back-to-top-btn" aria-label="Back to top"><i class="fas fa-arrow-up"></i></button>
`;
}

export function renderPage(o: LayoutOptions): string {
  const bodyClass = (o.variant === 'home' ? 'home-page' : 'home-page inner-page') + (isAnnouncementLive(o.announcement) ? ' has-announcement' : '');
  const scripts = o.scripts ?? [o.variant === 'home' ? '/js/home.js' : '/js/pages.js'];
  const doc = html`<!DOCTYPE html>
<html lang="en">

${renderHead(o)}

<body class="${bodyClass}" data-whatsapp="${o.contact.whatsapp_number}" data-email="${o.contact.email}" data-phone="${o.contact.phones[0]?.display ?? ''}">
${renderAnnouncement(o.announcement)}${renderHeader(o)}${renderEnquiryModal(o)}
  <main>
${o.main}
  </main>
${renderFooter(o)}
${o.beforeScripts ?? ''}
${scripts.map((src) => html`  <script src="${v(src)}"></script>`)}
</body>

</html>`;
  return doc.value;
}
