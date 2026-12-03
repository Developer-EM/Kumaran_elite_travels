import type { SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, ctaBand, ctaButton, curve, pageHero } from '../partials';
import { waLink } from '@/lib/whatsapp';

export function renderContact(c: SiteContent): string {
  const p = c.contactPage;
  const info = c.contact;
  const phone = info.phones[0];

  const main = html`${pageHero({
    compact: true,
    breadcrumb: breadcrumb('Contact'),
    eyebrow: p.hero.eyebrow,
    title: p.hero.title,
    description: p.hero.description,
    actions: [
      phone ? html`<a href="tel:${phone.tel}" class="btn-pill-primary"><i class="fas fa-phone-alt"></i> Call ${phone.display}</a>` : '',
      html`<a href="${waLink(info.whatsapp_number, 'Hi Kumaran Elite Travels, I would like to enquire.')}"
                target="_blank" rel="noopener noreferrer" class="btn-pill-secondary"><i class="fab fa-whatsapp"></i> WhatsApp Us</a>`,
    ],
    image: p.hero.image,
    imageAlt: p.hero.image_alt,
    insetImage: p.hero.inset_image,
    insetAlt: p.hero.inset_image_alt,
    wideMain: true,
  })}
    <!-- CURVED TRANSITION -->
${curve('warm-to-white', 'M0,18 C400,54 1040,0 1440,34 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- CONTACT DETAILS & ENQUIRY FORM -->
    <section class="page-section" id="contact-form-section">
      <div class="inner-container">
        <div class="contact-layout">
          <!-- Left: Verified Contact Info -->
          <div>
            <div class="section-intro ket-mb-24">
              <div class="section-eyebrow eyebrow-gold">
                <span class="eyebrow-line"></span>
                <span class="eyebrow-text">${p.info.eyebrow}</span>
              </div>
              <h2 class="section-title-serif">${p.info.title}</h2>
              <p class="section-lead">${p.info.lead}</p>
            </div>

            <div class="contact-info-stack">
              <div class="contact-detail-card">
                <div class="contact-detail-icon"><i class="fas fa-phone-alt"></i></div>
                <div class="contact-detail-body">
                  <h3>Phone Numbers</h3>
${info.phones.map((ph) => html`                  <a href="tel:${ph.tel}">${ph.display}</a>`)}
                </div>
              </div>
              <div class="contact-detail-card">
                <div class="contact-detail-icon"><i class="fas fa-envelope"></i></div>
                <div class="contact-detail-body">
                  <h3>Email Address</h3>
                  <a href="mailto:${info.email}">${info.email}</a>
                </div>
              </div>
              <div class="contact-detail-card">
                <div class="contact-detail-icon"><i class="fas fa-map-marker-alt"></i></div>
                <div class="contact-detail-body">
                  <h3>Office Address</h3>
                  <p>${info.address_line1}, ${info.address_line2},<br>${info.address_line3}</p>
                </div>
              </div>
              <div class="contact-detail-card">
                <div class="contact-detail-icon"><i class="fas fa-clock"></i></div>
                <div class="contact-detail-body">
                  <h3>Working Hours</h3>
                  <p>${info.hours_text}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Validated Enquiry Form -->
          <div class="contact-form-panel">
            <h2>${p.form.title}</h2>
            <p class="form-sub">${p.form.subtitle}</p>
            <form id="contactPageForm" novalidate>
              <div class="cf-grid">
                <div class="cf-field">
                  <label for="cf-name">Full Name *</label>
                  <input type="text" id="cf-name" name="name" placeholder="e.g. Rajesh Kumar" required autocomplete="name" maxlength="100">
                  <span class="cf-error" id="cf-name-error" aria-live="polite"></span>
                </div>
                <div class="cf-field">
                  <label for="cf-phone">Phone Number *</label>
                  <input type="tel" id="cf-phone" name="phone" placeholder="+91 98765 43210" required autocomplete="tel" maxlength="20">
                  <span class="cf-error" id="cf-phone-error" aria-live="polite"></span>
                </div>
                <div class="cf-field">
                  <label for="cf-email">Email Address (Optional)</label>
                  <input type="email" id="cf-email" name="email" placeholder="you@example.com" autocomplete="email" maxlength="200">
                  <span class="cf-error" id="cf-email-error" aria-live="polite"></span>
                </div>
                <div class="cf-field">
                  <label for="cf-service">Service Required *</label>
                  <select id="cf-service" name="service" required>
                    <option value="">Select a service</option>
${p.form.services.map((s) => html`                    <option value="${s}">${s}</option>`)}
                  </select>
                  <span class="cf-error" id="cf-service-error" aria-live="polite"></span>
                </div>
                <div class="cf-field cf-field--full">
                  <label for="cf-message">Trip Details / Message *</label>
                  <textarea id="cf-message" name="message" rows="4"
                    placeholder="Share your pickup location, destination, preferred dates, and passenger count..." required maxlength="2000"></textarea>
                  <span class="cf-error" id="cf-message-error" aria-live="polite"></span>
                </div>
              </div>

              <div class="cf-actions">
                <button type="submit" class="btn-pill-primary"><i class="fab fa-whatsapp"></i> Send via WhatsApp</button>
                <button type="button" id="contactEmailBtn" class="btn-pill-secondary"><i class="fas fa-envelope"></i> Send via Email</button>
              </div>
              <div id="contactFormStatus" class="cf-status" role="status" aria-live="polite"></div>
            </form>
          </div>
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO CREAM MAP -->
${curve('cream', 'M0,34 C460,0 980,54 1440,14 L1440,54 L0,54 Z', '#FBFAF7')}
    <!-- VERIFIED OFFICE MAP -->
    <section class="page-section page-section--cream">
      <div class="inner-container">
        <div class="section-header-row ket-mb-24">
          <div>
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">${p.map.eyebrow}</span>
            </div>
            <h2 class="section-title-serif ket-mb-4">${p.map.title}</h2>
          </div>
          <a href="${safeUrl(info.map_link_url)}"
            target="_blank" rel="noopener noreferrer" class="view-all-link">Open in Google Maps &#x2192;</a>
        </div>
        <div class="map-frame-wrap">
          <iframe
            title="${p.map.map_title}"
            src="${safeUrl(info.map_embed_url)}"
            loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,16 C460,54 980,0 1440,38 L1440,54 L0,54 Z', '#111113')}
${ctaBand(p.cta.eyebrow, p.cta.title, p.cta.text, [
  ctaButton(p.cta.actions[0], 'btn-pill-gold'),
  ctaButton(p.cta.actions[1], 'btn-pill-light-outline'),
])}`;

  return renderPage({
    variant: 'inner',
    active: 'contact',
    path: '/contact',
    seo: c.seo.contact,
    contact: info,
    announcement: c.announcement,
    main,
  });
}
