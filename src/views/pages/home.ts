import type { SiteContent } from '@/content/types';
import { html, raw, richTitle, safeUrl, jsonScript } from '../html';
import { renderPage } from '../layout';
import { byOrder } from '@/lib/sort';

export function renderHome(c: SiteContent): string {
  const hero = c.hero;
  const homeServices = c.services.filter((s) => s.show_on_home).sort(byOrder('home_sort_order'));
  const featured = c.places.filter((p) => p.is_featured).sort(byOrder('featured_sort_order'));
  const fleet = c.vehicles.filter((v) => v.show_on_home).sort(byOrder('home_sort_order'));
  const pkgs = c.packages.filter((p) => p.show_on_home).sort(byOrder('sort_order'));
  const carousel = c.gallery.filter((g) => g.show_in_home_carousel).sort(byOrder('sort_order'));
  const reviews = [...c.testimonials].sort(byOrder('sort_order'));
  const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

  const main = html`
    <!-- HERO SECTION -->
    <section class="home-hero" id="home">
      <div class="hero-bg-wrapper">
        <div class="hero-carousel" id="heroCarousel" aria-hidden="true">
${hero.slides.map(
  (s, i) => html`          <div class="hero-slide${i === 0 ? ' active' : ''}">
            <img src="${safeUrl(s.image)}" alt="${s.alt}" ${i === 0 ? html`loading="eager" fetchpriority="high"` : html`loading="lazy"`}>
          </div>`,
)}
        </div>
${hero.background_video_url ? html`        <video class="ket-hero-video" src="${safeUrl(hero.background_video_url)}" autoplay muted loop playsinline aria-hidden="true"></video>` : ''}
      </div>
      <div class="hero-overlay" aria-hidden="true"></div>

      <div class="hero-container">
        <div class="hero-content-col">
          <div class="hero-cert">
            <div class="hero-cert-icon"><img src="/assets/emblem_of_india.svg" alt="State Emblem of India"
                class="hero-emblem-img" width="30" height="42"></div>
            <div class="hero-cert-text">
              <span class="cert-line-1">Certified by</span>
              <strong class="cert-line-2">Ministry of Tourism</strong>
              <span class="cert-line-3">Government of India</span>
            </div>
          </div>
          <div class="hero-eyebrow"><span class="hero-eyebrow-line"></span><span class="hero-eyebrow-text">${hero.eyebrow}</span></div>
          <h1 class="hero-title">${richTitle(hero.headline)}</h1>
          <p class="hero-desc">${hero.subtext}</p>
          <div class="hero-actions">
            <a href="${safeUrl(hero.cta_primary_link)}" class="btn-hero-primary">${hero.cta_primary_text}</a>
            <a href="${safeUrl(hero.cta_secondary_link)}" class="btn-hero-secondary">${hero.cta_secondary_text}</a>
          </div>
        </div>
      </div>
    </section>

    <!-- ANIMATED STATISTICS STRIP -->
    <section class="stats-strip" id="statsStrip" aria-label="Our achievements">
      <div class="stats-strip-inner">
${c.stats.map(
  (s, i) => html`${i > 0 ? html`        <div class="stats-strip-divider"></div>
` : ''}        <div class="stats-strip-item">
          <div class="ss-number" data-target="${s.value}" data-suffix="${s.suffix}">0</div>
          <div class="ss-label">${s.label}</div>
        </div>`,
)}
      </div>
    </section><!-- ABOUT SECTION -->
    <section class="about-section" id="about">
      <div class="about-inner">
        <div class="about-image-col">
          <img src="${safeUrl(c.homeAbout.image)}" alt="${c.homeAbout.image_alt}"
            class="about-hero-img" loading="lazy">
        </div>
        <div class="about-content-col">
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">${c.homeAbout.eyebrow}</span>
          </div>
          <h2 class="about-heading">${richTitle(c.homeAbout.heading)}</h2>
${c.homeAbout.paragraphs.map((p) => html`          <p class="about-text">${p}</p>`)}
          <div class="about-pillars">
${c.homeAbout.pillars.map((p) => html`            <div class="about-pillar"><i class="${p.icon}"></i><span>${p.text}</span></div>`)}
          </div>
          <a href="/about" class="about-learn-more">${c.homeAbout.link_label} <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg></a>
        </div>
      </div>
    </section>

    <!-- OUR SERVICES SECTION -->
    <section class="services-section-home" id="services">
      <div class="home-section">
        <div class="services-header-home">
          <div>
            <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">WHAT WE
                OFFER</span></div>
            <h2 class="section-heading">Our Services</h2>
          </div>
          <div class="services-filter-tabs" role="tablist" aria-label="Service categories">
            <button class="svc-tab active" data-filter="all" role="tab" aria-selected="true">All</button>
            <button class="svc-tab" data-filter="travels" role="tab" aria-selected="false">Travels</button>
            <button class="svc-tab" data-filter="tours" role="tab" aria-selected="false">Tours</button>
          </div>
        </div>
        <div class="services-cards-grid" id="services-grid">
${homeServices.map(
  (s) => html`          <a href="${safeUrl(s.home_link)}" class="svc-card" data-category="${s.home_category ?? 'travels'}">
            <div class="svc-card-thumb">
              <img src="${safeUrl(s.home_image || s.image)}" alt="${s.home_title || s.title}" loading="lazy">
            </div>
            <h3 class="svc-card-name">${s.home_title || s.title}</h3>
            <p class="svc-card-desc">${s.home_summary || s.summary}</p>
            <span class="svc-card-link">${s.home_link_label || 'Book Now'} <i class="fas fa-arrow-right"></i></span>
          </a>`,
)}
        </div>
      </div>
    </section><!-- TOP DESTINATIONS -->
    <section class="home-section" id="destinations">
      <div class="section-header-row">
        <div>
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">EXPLORE</span></div>
          <h2 class="section-heading">Top Destinations</h2>
        </div>
        <a href="/destinations" class="view-all-link">Explore All Destinations &#x2192;</a>
      </div>
      <div class="dest-collage">
${featured.map(
  (p, i) => html`        <a href="/destinations/${p.slug}" class="dest-item${i === 0 ? ' dest-item-prominent' : ''}"><img src="${safeUrl(p.image)}"
            alt="${p.image_alt}" loading="lazy">
          <div class="dest-overlay"></div>
          <div class="dest-info">
            <h3>${p.name}</h3><span>${p.tagline}</span>
          </div>
        </a>`,
)}
      </div>
    </section>

    <!-- VEHICLE FLEET -->
    <section class="fleet-section-new" id="fleet">
      <div class="home-section">
        <div class="section-header-row">
          <div>
            <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">OUR FLEET</span>
            </div>
            <h2 class="section-heading">Travel With a Comfortable Fleet</h2>
          </div>
          <a href="/vehicles" class="view-all-link">View All Vehicles &#x2192;</a>
        </div>
        <div class="fleet-grid-new">
${fleet.map(
  (v) => html`          <a href="/vehicles" class="fleet-item">
            <div class="fleet-item-img"><img src="${safeUrl(v.home_image || v.image)}" alt="${v.image_alt}" loading="lazy"></div>
            <h4>${v.home_name || v.name}</h4><span>${v.home_seats_label ?? ''}</span>
            <div class="fleet-item-cta">Enquire Now</div>
          </a>`,
)}
        </div>
      </div>
    </section>

    <!-- CURATED TRAVEL PACKAGES -->
    <section class="home-section" id="packages">
      <div class="section-header-row">
        <div>
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">HANDPICKED</span>
          </div>
          <h2 class="section-heading">Curated Travel Packages</h2>
        </div>
        <a href="/packages" class="view-all-link">View All Packages &#x2192;</a>
      </div>
      <div class="pkg-grid" id="pkgGrid">
${pkgs.map(
  (p) => html`        <a href="/packages/${p.slug}" class="pkg-card"><img src="${safeUrl(p.image)}" alt="${p.title}" loading="lazy">
          <div class="pkg-overlay"></div>
          <div class="pkg-info">
            <h4>${p.title}</h4><span>${p.home_duration_label || p.duration_label}</span>
          </div>
        </a>`,
)}
      </div>
      <div class="pkg-toggle-wrapper">
        <button type="button" class="btn-pkg-toggle" id="pkgToggleBtn" aria-expanded="false">
          <span class="btn-text">View More Packages</span>
          <i class="fas fa-chevron-down toggle-icon"></i>
        </button>
      </div>
    </section><!-- GALLERY SECTION - Polaroid Carousel -->
    <section class="gallery-section" id="gallery">
      <div class="gallery-header">
        <div class="section-eyebrow centered"><span class="eyebrow-line"></span><span class="eyebrow-text">OUR
            GALLERY</span><span class="eyebrow-line"></span></div>
        <h2 class="gallery-heading">Moments From Our Journeys</h2>
      </div>
      <div class="polaroid-stage" id="polaroidStage" role="region" aria-label="Gallery carousel" tabindex="0">
        <svg class="polaroid-string-svg" aria-hidden="true">
          <path id="polaroidStringPath" fill="none" stroke="#a89070" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <div class="polaroid-cards" id="polaroidCards"></div>
        <div class="polaroid-bar">
          <div class="polaroid-caption" id="polaroidCaption" aria-live="polite"></div>
          <div class="polaroid-controls">
            <button type="button" class="pol-btn" id="polPrevBtn" aria-label="Previous photo">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M10 3 5 8l5 5" stroke="currentColor" stroke-width="1.4" />
              </svg>
            </button>
            <span class="pol-count" id="polCount" aria-hidden="true"><b>01</b> / ${pad2(carousel.length)}</span>
            <button type="button" class="pol-btn" id="polNextBtn" aria-label="Next photo">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="m6 3 5 5-5 5" stroke="currentColor" stroke-width="1.4" />
              </svg>
            </button>
          </div>
        </div>
        <div class="pol-sr-only" aria-live="polite" id="polAriaLive"></div>
      </div>
    </section>

    <!-- CUSTOMER REVIEWS -->
    <section class="reviews-section" id="reviews">
      <div class="reviews-container">
        <div class="reviews-header-row">
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">TESTIMONIALS</span>
          </div>
          <h2 class="reviews-title">What Our Customers Say</h2>
        </div>
        <div class="reviews-carousel-wrap">
          <div class="reviews-track" id="reviewsTrack">
${reviews.map(
  (r) => html`            <div class="review-slide">
              <div class="review-card">
                <div class="review-card-top"><img src="${safeUrl(r.avatar)}" alt="${r.name}"
                    class="review-card-avatar" loading="lazy">
                  <div>
                    <div class="review-card-name">${r.name}</div>
                    <div class="review-card-city">${r.city}</div>
                  </div>
                  <div class="review-card-stars">${'★'.repeat(r.rating)}</div>
                </div><span class="review-card-quote">&ldquo;</span>
                <p class="review-card-text">${r.text}</p>
              </div>
            </div>`,
)}
          </div>
        </div>
        <div class="reviews-nav-row">
          <button id="reviewPrev" class="reviews-nav-btn" aria-label="Previous review"><svg viewBox="0 0 24 24"
              fill="currentColor">
              <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
            </svg></button>
          <div class="review-dots" id="reviewDots">
            ${raw(reviews.map((_, i) => `<span${i === 0 ? ' class="active"' : ''} data-idx="${i}"></span>`).join(''))}
          </div>
          <button id="reviewNext" class="reviews-nav-btn" aria-label="Next review"><svg viewBox="0 0 24 24"
              fill="currentColor">
              <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
            </svg></button>
        </div>
      </div>
    </section>



`;

  const slides = carousel.map((g) => ({ image: g.image, title: g.title, caption: g.caption }));
  return renderPage({
    variant: 'home',
    active: 'home',
    path: '/',
    seo: c.seo.home,
    contact: c.contact,
    announcement: c.announcement,
    main,
    beforeScripts: html`  <script type="application/json" id="polaroidData">${jsonScript(slides)}</script>`,
  });
}
