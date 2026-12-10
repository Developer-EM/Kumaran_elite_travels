/**
 * One responsive <img> for the page heroes (Packages, Destinations, Services, Gallery, Contact):
 * resized through the image optimizer (srcSet from src/lib/images.ts), with width/height so the
 * browser reserves the space before the file arrives (no layout shift). The CSS crops the image
 * to its box (object-fit: cover), so width/height only need the box's shape when the file's
 * real size is not known.
 */
import { html, safeUrl, type SafeHtml } from './html';
import { CARD_WIDTHS, HERO_WIDTHS, PHOTO_WIDTHS, avifSrcSet, fallbackUrl, optimizedUrl, srcSet } from '@/lib/images';

export interface HeroImageOptions {
  src: string;
  alt: string;
  className: string;
  /** The `sizes` attribute: how wide the image is drawn. */
  sizes: string;
  /** Width and height: the file's natural size when known, otherwise the box's shape. */
  width: number;
  height: number;
  /** The file's natural width, when known: no srcset candidate is offered above it. */
  naturalWidth?: number;
  /** The first, above-the-fold image: loaded at once with high priority. Others load lazily. */
  eager?: boolean;
}

/** <source> with the photo's AVIF versions, for a <picture>; empty when there are none. */
export function avifSource(src: string, naturalWidth: number | null | undefined, sizes: string): SafeHtml | '' {
  const set = avifSrcSet(src, naturalWidth);
  return set ? html`<source type="image/avif" srcset="${set}" sizes="${sizes}">` : '';
}

/** A page's banner photo, loaded at once. */
export function bannerImg(o: Omit<HeroImageOptions, 'eager'>): SafeHtml {
  return pictureImg({ ...o, eager: true });
}

/** heroImg, as AVIF where the browser can show it. */
export function pictureImg(o: HeroImageOptions): SafeHtml {
  const img = heroImg(o);
  const source = avifSource(safeUrl(o.src), o.naturalWidth, o.sizes);
  return source ? html`<picture class="ket-picture">${source}${img}</picture>` : img;
}

export function heroImg(o: HeroImageOptions): SafeHtml {
  const src = safeUrl(o.src);
  const set = srcSet(src, o.naturalWidth, o.eager ? HERO_WIDTHS : PHOTO_WIDTHS);
  return html`<img class="${o.className}" src="${fallbackUrl(src, o.naturalWidth)}"${set ? html` srcset="${set}" sizes="${o.sizes}"` : ''} alt="${o.alt}" width="${o.width}" height="${o.height}"${
    o.eager ? html` fetchpriority="high" loading="eager"` : html` loading="lazy" decoding="async"`
  }>`;
}

/**
 * The image attributes for a photo in a card: resized copies for the slot (`sizes` = how wide it
 * is drawn), loaded lazily. The CSS sizes and crops it; width and height give the slot's shape.
 */
export function cardImg(o: { src: string; alt: string; className?: string; sizes: string; width: number; height: number }): SafeHtml {
  const src = safeUrl(o.src);
  // One entry per file: widths above the photo's own give the same file again.
  const set = [...new Map(CARD_WIDTHS.map((w) => [optimizedUrl(src, w), w] as const).reverse())].reverse().filter(([url]) => url !== src);
  return html`<img${o.className ? html` class="${o.className}"` : ''} src="${optimizedUrl(src, 640)}"${
    set.length ? html` srcset="${set.map(([url, w]) => `${url} ${w}w`).join(', ')}" sizes="${o.sizes}"` : ''
  } alt="${o.alt}" width="${o.width}" height="${o.height}" loading="lazy" decoding="async">`;
}
