/** Reusable inner-page building blocks, ported 1:1 from pages.css-based markup. */
import type { Cta, IconText } from '@/content/types';
import { html, richTitle, safeUrl, type SafeHtml } from './html';
import { waLink } from '@/lib/whatsapp';

/** Arrow icons trail the label on the original pages; all other icons lead it. */
function iconWrap(cta: Cta): SafeHtml {
  if (!cta.icon) return html`${cta.label}`;
  return /arrow/.test(cta.icon) ? html`${cta.label} <i class="${cta.icon}"></i>` : html`<i class="${cta.icon}"></i> ${cta.label}`;
}

/** Renders a CTA as a link, or as an enquiry-modal button when `enquire` is set. */
export function ctaButton(cta: Cta | null | undefined, className: string): SafeHtml | '' {
  if (!cta) return '';
  if (cta.enquire) {
    return html`<button type="button" class="${className}" data-enquire-service="${cta.enquire.service}"${
      cta.enquire.message ? html` data-enquire-msg="${cta.enquire.message}"` : ''
    }${cta.enquire.item ? html` data-enquire-item="${cta.enquire.item}"` : ''}>${iconWrap(cta)}</button>`;
  }
  const external = /^https?:/i.test(cta.href ?? '');
  return html`<a href="${safeUrl(cta.href)}" class="${className}"${external ? html` target="_blank" rel="noopener noreferrer"` : ''}>${iconWrap(cta)}</a>`;
}

/** The same button, telling the enquiry popup which package, vehicle or place it is for. */
export function withEnquireItem(cta: Cta | null | undefined, item: string): Cta | null | undefined {
  return cta?.enquire ? { ...cta, enquire: { ...cta.enquire, item } } : cta;
}

export function waButton(number: string, message: string, label: string, className = 'btn-pill-primary'): SafeHtml {
  return html`<a class="${className}"
                  href="${waLink(number, message)}"
                  target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp"></i> ${label}</a>`;
}

export function breadcrumb(current: string, trail: { href: string; label: string }[] = []): SafeHtml {
  return html`<nav class="page-breadcrumb" aria-label="Breadcrumb">
              <a href="/">Home</a>
${trail.map(
  (t) => html`              <span class="bc-sep">&#x25CF;</span>
              <a href="${safeUrl(t.href)}">${t.label}</a>`,
)}
              <span class="bc-sep">&#x25CF;</span>
              <span class="bc-current">${current}</span>
            </nav>`;
}

export interface PageHeroOptions {
  compact?: boolean;
  breadcrumb: SafeHtml;
  eyebrow: string;
  title: string;
  description: string;
  actions: (SafeHtml | "")[];
  meta?: IconText[];
  image: string;
  imageAlt: string;
  insetImage: string;
  insetAlt: string;
  wideMain?: boolean;
  badge?: { title: string; subtitle: string };
}

export function pageHero(o: PageHeroOptions): SafeHtml {
  return html`    <!-- CURVED HERO SECTION -->
    <section class="page-hero${o.compact ? ' page-hero--compact' : ''}">
      <div class="inner-container">
        <div class="page-hero-grid">
          <div>
            ${o.breadcrumb}
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">${o.eyebrow}</span>
            </div>
            <h1 class="page-hero-title">${richTitle(o.title)}</h1>
            <p class="page-hero-desc">${o.description}</p>
            <div class="page-hero-actions">
${o.actions.map((a) => html`              ${a}`)}
            </div>
${
  o.meta && o.meta.length
    ? html`            <div class="page-hero-meta">
${o.meta.map((m) => html`              <span class="hero-meta-item"><i class="${m.icon}"></i> ${m.text}</span>`)}
            </div>
`
    : ''
}          </div>

          <div class="hero-visual-arch">
            <div class="arch-gold-ring" aria-hidden="true"></div>
            <div class="arch-frame-main${o.wideMain ? ' arch-frame-main--wide' : ''}">
              <img src="${safeUrl(o.image)}" alt="${o.imageAlt}">
            </div>
            <div class="arch-frame-inset">
              <img src="${safeUrl(o.insetImage)}" alt="${o.insetAlt}">
            </div>
${
  o.badge
    ? html`            <div class="arch-badge-pill">
              <img src="/assets/emblem_of_india.svg" alt="State Emblem of India">
              <span>${o.badge.title}<small>${o.badge.subtitle}</small></span>
            </div>
`
    : ''
}          </div>
        </div>
      </div>
    </section>
`;
}

/** Curved SVG section transition. `path` and `fill` are copied from the original pages. */
export function curve(modifier: string, path: string, fill: string): SafeHtml {
  return html`    <div class="curve-divider curve-divider--${modifier}" aria-hidden="true">
      <svg viewBox="0 0 1440 54" preserveAspectRatio="none">
        <path d="${path}" fill="${fill}"></path>
      </svg>
    </div>
`;
}

export function ctaBand(eyebrow: string, title: string, text: string, actions: (SafeHtml | "")[]): SafeHtml {
  return html`    <!-- CONNECTED CTA BAND -->
    <section class="cta-band">
      <div class="inner-container">
        <div class="cta-band-box">
          <div class="cta-band-copy">
            <div class="section-eyebrow">
              <span class="eyebrow-line ket-gold-light-bg"></span>
              <span class="eyebrow-text ket-gold-light-text">${eyebrow}</span>
            </div>
            <h2>${title}</h2>
            <p>${text}</p>
          </div>
          <div class="cta-band-actions">
${actions.map((a) => html`            ${a}`)}
          </div>
        </div>
      </div>
    </section>
`;
}

export function sectionIntro(eyebrow: string, title: string, lead?: string, opts: { center?: boolean } = {}): SafeHtml {
  return html`        <div class="section-intro${opts.center ? ' section-intro--center' : ''}">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${title}</h2>
${lead ? html`          <p class="section-lead">${lead}</p>` : ''}
        </div>
`;
}

/** Filter heading + pill bar used on Services / Packages / Destinations / Vehicles. */
export function filterBar(eyebrow: string, title: string, target: string, label: string, pills: [string, string][]): SafeHtml {
  return html`        <div class="filter-bar">
          <div class="section-intro ket-mb-0">
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">${eyebrow}</span>
            </div>
            <h2 class="section-title-serif ket-mb-0">${title}</h2>
          </div>

          <div class="filter-pills" data-filter-container="${target}" role="tablist" aria-label="${label}">
${pills.map(
  ([key, text], i) =>
    html`            <button type="button" class="filter-pill${i === 0 ? ' active' : ''}" data-filter="${key}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}">${text}</button>`,
)}
          </div>
        </div>
`;
}

export function commitmentList(items: { kicker: string; title: string; text: string }[], topMargin = false): SafeHtml {
  return html`        <div class="commitment-list${topMargin ? ' ket-mt-8' : ''}">
${items.map(
  (i) => html`          <div class="commitment-item">
            <span>${i.kicker}</span>
            <h3>${i.title}</h3>
            <p>${i.text}</p>
          </div>`,
)}
        </div>
`;
}

export function phoneButton(display: string, tel: string, className = 'btn-pill-light-outline'): SafeHtml {
  return html`<a href="tel:${tel}" class="${className}"><i class="fas fa-phone-alt"></i> ${display}</a>`;
}
