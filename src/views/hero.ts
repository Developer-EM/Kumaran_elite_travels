/**
 * Home hero: full-screen media only (image, video or slideshow) with a curved bottom edge that
 * flows into the black statistics strip. No text or buttons by design.
 */
import type { HeroSection } from '@/content/types';
import { html, raw, safeUrl, type SafeHtml } from './html';
import { effectiveHero } from '@/lib/hero';
import { optimizedUrl, srcSet } from '@/lib/images';

const MOBILE_WIDTHS = [640, 828, 1080];
/**
 * Rendered width of a cover-fitted landscape image: on portrait screens the hero's height decides
 * (about 1.35 × the viewport height for 3:2 photos), so 100vw would pick a blurry, too-small file.
 */
const HERO_SIZES = '(max-aspect-ratio: 4/3) 135vh, 100vw';
/** Must match the stats strip background (home.css: .stats-strip { background: #000 }). */
const CURVE_FILL = '#000000';

/** alt="" marks an image decorative; admin-written alt text is used as-is. */
function img(src: string, alt: string, extra: SafeHtml | '' = ''): SafeHtml {
  const set = srcSet(src);
  return html`<img class="ket-hero-img" src="${optimizedUrl(safeUrl(src), 1920)}"${set ? html` srcset="${set}" sizes="${HERO_SIZES}"` : ''} alt="${alt}"${extra}>`;
}

function picture(desktop: string, mobile: string | null, alt: string): SafeHtml {
  const first = html` fetchpriority="high" loading="eager"`;
  if (!mobile) return img(desktop, alt, first);
  const mobileSet = srcSet(mobile, MOBILE_WIDTHS) || safeUrl(mobile);
  return html`<picture>
          <source media="(max-width: 767px)" srcset="${mobileSet}" sizes="100vw">
          ${img(desktop, alt, first)}
        </picture>`;
}

function videoType(url: string): string {
  if (/\.webm(\?|$)/i.test(url)) return 'video/webm';
  if (/\.mp4(\?|$)/i.test(url)) return 'video/mp4';
  return '';
}

function renderMedia(h: HeroSection): SafeHtml {
  if (h.media_type === 'video' && h.video_url) {
    const poster = h.poster || h.image;
    const type = videoType(h.video_url);
    const label = h.image_alt ? html` role="img" aria-label="${h.image_alt}"` : html` aria-hidden="true"`;
    return html`<video class="ket-hero-video" autoplay muted loop playsinline preload="metadata" disablepictureinpicture tabindex="-1"${
      poster ? html` poster="${optimizedUrl(safeUrl(poster), 1200)}"` : ''
    }${label}>
          <source src="${safeUrl(h.video_url)}"${type ? html` type="${type}"` : ''}>
        </video>
        ${raw(
          // Runs before first paint: visitors who prefer reduced motion get the poster, not playback.
          `<script>(function(v){if(v&&window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches){v.removeAttribute('autoplay');v.pause();}})(document.currentScript.previousElementSibling);</script>`,
        )}`;
  }

  if (h.media_type === 'slideshow') {
    const n = h.slides.length;
    const slides = h.slides.map((s, i) =>
      i === 0
        ? html`<div class="ket-hero-slide is-active">${picture(s.image, null, s.alt)}</div>`
        : // Later slides load on demand (home.js), so only the first image is fetched up front.
          html`<div class="ket-hero-slide" aria-hidden="true"><img class="ket-hero-img" data-src="${optimizedUrl(safeUrl(s.image), 1920)}"${
            srcSet(s.image) ? html` data-srcset="${srcSet(s.image)}" sizes="${HERO_SIZES}"` : ''
          } alt="${s.alt}" decoding="async"></div>`,
    );
    const dots = h.slides.map(
      (_, i) =>
        html`<button type="button" class="ket-hero-dot${i === 0 ? ' is-active' : ''}" data-index="${i}" aria-label="Show slide ${i + 1} of ${n}"${
          i === 0 ? html` aria-current="true"` : ''
        }></button>`,
    );
    return html`<div class="ket-hero-slides" id="heroSlides" data-interval="${h.slide_interval * 1000}">
        ${slides}
      </div>
      <div class="ket-hero-controls" role="group" aria-label="Slideshow controls">
        <button type="button" class="ket-hero-pause" id="heroPause" aria-label="Pause slideshow" aria-pressed="false"><span aria-hidden="true"></span></button>
        ${dots}
      </div>`;
  }

  return picture(h.image ?? '', h.image_mobile, h.image_alt);
}

export function renderHero(hero: HeroSection): SafeHtml {
  const h = effectiveHero(hero);
  return html`    <!-- HERO: full-screen media only (CMS: Home page → Hero) -->
    <h1 class="ket-sr-only">Kumaran Elite Travels — Tours and Travels</h1>
    <section class="home-hero home-hero--${h.media_type}" id="home">
      <div class="ket-hero-media">
        ${renderMedia(h)}
      </div>
      <svg class="ket-hero-curve" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M0 0C480 133.3 960 133.3 1440 0V100H0Z" fill="${CURVE_FILL}"></path>
      </svg>
    </section>
`;
}
