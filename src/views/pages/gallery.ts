import type { GalleryItem, ImageSize, SeoMeta, SiteContent } from '@/content/types';
import { html, safeUrl, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { compactBanner, heroButtons, heroTitle, resolveHeroText } from '../page-hero';
import { DEFAULT_GALLERY_COVER_ALT } from '@/lib/gallery-cover';
import { isOptimizable, optimizedUrl } from '@/lib/images';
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

/** Photos shown at first, and added by each click on "Load more". */
export const GALLERY_PAGE_SIZE = 24;
/** Widths the photos are offered in (allowed by Next.js' image optimizer). */
const WIDTHS = [256, 384, 640, 828, 1200];
const SIZES = '(min-width: 1440px) 285px, (min-width: 1024px) 30vw, 45vw';
/** Shape of the tile until the photo has loaded, when its size could not be read. */
const UNKNOWN_SIZE: ImageSize = { width: 4, height: 3 };

interface TileOptions {
  src: string;
  alt: string;
  size: ImageSize | null | undefined;
  /** What the photo's button says to screen readers. */
  label: string;
  /** Title over the photo and in the viewer, and the longer text for the viewer only. */
  title: string;
  caption: string;
  isCover?: boolean;
  /** In the first row: loaded at once, with priority. */
  eager: boolean;
  /** Waiting behind "Load more". */
  hidden?: boolean;
}

/**
 * One photo, whole: the tile has the photo's own shape. --rows is its height in hundredths of
 * the column width, which is what the grid's rows are (public/css/pages.css, .gl-mosaic).
 * public/js/gallery.js opens data-full, the stored file, in the viewer.
 */
function tile(o: TileOptions): SafeHtml {
  const src = safeUrl(o.src);
  const { width, height } = o.size ?? UNKNOWN_SIZE;
  // No copy wider than the photo itself.
  const widths = WIDTHS.filter((w, i) => !o.size || i === 0 || WIDTHS[i - 1] < width);
  const set = isOptimizable(src) ? widths.map((w) => `${optimizedUrl(src, w)} ${o.size ? Math.min(w, width) : w}w`).join(', ') : '';
  return html`          <figure class="gl-tile${o.isCover ? ' gl-cover' : ''}${o.size ? '' : ' gl-unsized'}" style="--ratio:${width} / ${height};--rows:${Math.ceil((height / width) * 100)}"${o.hidden ? html` hidden` : ''}>
            <img class="gl-img" src="${optimizedUrl(src, 640)}"${set ? html` srcset="${set}" sizes="${SIZES}"` : ''} alt="${o.alt}" width="${width}" height="${height}"${
              o.eager ? html` fetchpriority="high" loading="eager"` : html` loading="lazy" decoding="async"`
            }>
${o.title && !o.isCover ? html`            <figcaption class="gl-caption">${o.title}</figcaption>\n` : ''}            <button type="button" class="gl-open"${o.isCover ? '' : html` data-gl-photo`} data-full="${src}" data-alt="${o.alt}" data-title="${o.title}" data-caption="${o.caption}" aria-haspopup="dialog" aria-label="${o.label}"></button>
          </figure>
`;
}

/** Admin "Order", lowest first; the same number: newest first. */
export function galleryOrder(a: GalleryItem, b: GalleryItem): number {
  return byOrder('sort_order')(a, b) || (Date.parse(b.created_at ?? '') || 0) - (Date.parse(a.created_at ?? '') || 0);
}

export function renderGallery(c: SiteContent): string {
  const photos = c.gallery.filter((g) => g.is_published).sort(galleryOrder);
  const cover = c.galleryCover.image ? c.galleryCover : null;
  // The first row is the title tile and at most two photos.
  const eagerPhotos = cover ? 1 : 2;

  const hero = resolveHeroText('gallery', c);
  const main = html`${compactBanner('gallery', c)}    <!-- HERO: every published photo, uncropped; the title, text and button sit in the first tile -->
    <section class="gl-hero" aria-labelledby="galleryTitle">
      <div class="inner-container">
        <div class="gl-frame">
          <div class="gl-mosaic">
            <div class="gl-title-cell">
              <div class="section-eyebrow eyebrow-gold">
                <span class="eyebrow-line"></span>
                <span class="eyebrow-text">${hero.eyebrow}</span>
              </div>
              <h1 class="gl-title" id="galleryTitle">${heroTitle(hero)}</h1>
              <p class="gl-text">${hero.description}</p>
${heroButtons(hero).map((b) => html`              <a href="${safeUrl(b.href)}" class="btn-pill-gold gl-btn"${/^https?:/i.test(b.href) ? html` target="_blank" rel="noopener noreferrer"` : ''}>${b.label}${b.icon ? html` <i class="${b.icon}" aria-hidden="true"></i>` : ''}</a>
`)}            </div>
${
  cover
    ? tile({ src: cover.image ?? '', alt: cover.alt || DEFAULT_GALLERY_COVER_ALT, size: cover.size, label: `View photo: ${cover.alt || DEFAULT_GALLERY_COVER_ALT}`, title: cover.alt, caption: '', isCover: true, eager: true })
    : ''
}${photos.map((g, i) =>
  tile({
    src: g.image,
    alt: g.caption ? `${g.title} — ${g.caption}` : g.title,
    size: g.image_size,
    label: `View photo ${i + 1} of ${photos.length}${g.title ? `: ${g.title}` : ''}`,
    title: g.title,
    caption: g.caption,
    eager: i < eagerPhotos,
    hidden: i >= GALLERY_PAGE_SIZE,
  }),
)}          </div>
        </div>
${
  photos.length > GALLERY_PAGE_SIZE
    ? html`        <div class="gl-more"><button type="button" class="btn-pill-gold" data-gl-more="${GALLERY_PAGE_SIZE}">Load more photos</button></div>
        <noscript><style>.gl-tile[hidden]{display:block}.gl-more{display:none}</style></noscript>
`
    : ''
}      </div>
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
    scripts: ['/js/pages.js', '/js/gallery.js'],
  });
}
