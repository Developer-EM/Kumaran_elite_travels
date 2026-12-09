import type { GalleryItem, SeoMeta, SiteContent } from '@/content/types';
import { html, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { heroImg } from '../hero-image';
import { DEFAULT_GALLERY_COVER_ALT, type GalleryCover } from '@/lib/gallery-cover';
import { byOrder } from '@/lib/sort';

/** Used until a "gallery" row is added to the SEO settings. */
const FALLBACK_SEO: SeoMeta = {
  page_key: 'gallery',
  title: 'Photo Gallery | Kumaran Elite Travels, Trichy',
  description: 'Moments from our journeys across South India: hill stations, temple towns and coastal getaways with Kumaran Elite Travels, Tiruchirappalli.',
  keywords: '',
  og_title: null,
  og_description: null,
  og_image: null,
};

/**
 * The mosaic has no empty cells. The title cell is 2 columns × 2 rows (desktop, tablet) or a full
 * row of its own (phones). The optional cover image (admin: Gallery → cover image) sits beside
 * it: 2 × 2 on desktops, 1 column × 2 rows on tablets, a full row on phones. The cells left over
 * in the last row are filled by making the last photos 2 columns wide. Returns, per breakpoint,
 * how many of the last photos are wide.
 */
function wideCounts(n: number, cover: boolean): { d: number; t: number; m: number } {
  const fill = (cols: number, used: number) => (cols - (used % cols)) % cols;
  return {
    d: Math.min(n, fill(4, 4 + (cover ? 4 : 0) + n)), // desktop: 4 columns, title 2 × 2
    t: Math.min(n, fill(3, 4 + (cover ? 2 : 0) + n)), // tablet: 3 columns, title 2 × 2
    m: Math.min(n, fill(2, n)), // phones: 2 columns, title (and cover) a full row of their own
  };
}

/** The admin-chosen cover: a designed hero frame, so the photo is cropped to fill it. */
function coverTile(cover: GalleryCover): SafeHtml {
  return html`        <figure class="gl-tile gl-cover">
          ${heroImg({
            src: cover.image ?? '',
            alt: cover.alt || DEFAULT_GALLERY_COVER_ALT,
            className: 'gl-img',
            sizes: '(max-width: 600px) 100vw, (max-width: 1024px) 34vw, 50vw',
            width: cover.size?.width ?? 1600,
            height: cover.size?.height ?? 1000,
            naturalWidth: cover.size?.width,
            eager: true,
          })}
        </figure>
`;
}

function tile(g: GalleryItem, i: number, n: number, wide: { d: number; t: number; m: number }, eager: boolean): SafeHtml {
  const fromEnd = n - i; // 1 = last photo
  const cls = ['gl-tile', fromEnd <= wide.d ? 'gl-wide-d' : '', fromEnd <= wide.t ? 'gl-wide-t' : '', fromEnd <= wide.m ? 'gl-wide-m' : '']
    .filter(Boolean)
    .join(' ');
  return html`        <figure class="${cls}">
          ${heroImg({
            src: g.image,
            alt: g.caption ? `${g.title} — ${g.caption}` : g.title,
            className: 'gl-img',
            sizes: '(max-width: 600px) 50vw, (max-width: 1024px) 34vw, 25vw',
            width: 600,
            height: 450,
            eager,
          })}
          <figcaption class="gl-caption">${g.title}</figcaption>
        </figure>`;
}

export function renderGallery(c: SiteContent): string {
  const photos = c.gallery.filter((g) => g.is_published).sort(byOrder('sort_order'));
  const cover = c.galleryCover.image ? c.galleryCover : null;
  const wide = wideCounts(photos.length, Boolean(cover));

  const main = html`    <!-- HERO: photo mosaic; the title, text and button sit in one cell of the grid -->
    <section class="gl-hero" aria-labelledby="galleryTitle">
      <div class="inner-container">
        <div class="gl-mosaic">
          <div class="gl-title-cell">
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">OUR GALLERY</span>
            </div>
            <h1 class="gl-title" id="galleryTitle">Moments From Our Journeys</h1>
            <p class="gl-text">Hill stations, temple towns and coastal getaways across South India, travelled with our guests from Trichy.</p>
            <a href="/packages" class="btn-pill-gold gl-btn">View Tour Packages <i class="fas fa-arrow-right" aria-hidden="true"></i></a>
          </div>
${cover ? coverTile(cover) : ''}${photos.map((g, i) => tile(g, i, photos.length, wide, !cover && i === 0))}
        </div>
      </div>
    </section>
`;

  return renderPage({
    variant: 'inner',
    active: 'gallery',
    path: '/gallery',
    seo: c.seo.gallery ?? FALLBACK_SEO,
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
