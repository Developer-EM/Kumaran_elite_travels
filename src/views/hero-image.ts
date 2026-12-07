/**
 * One responsive <img> for the page heroes (Packages, Destinations, Services, Gallery, Contact):
 * resized through the image optimizer (srcSet from src/lib/images.ts), with width/height so the
 * browser reserves the space before the file arrives (no layout shift). The CSS crops the image
 * to its box (object-fit: cover), so width/height only need the box's shape when the file's
 * real size is not known.
 */
import { html, safeUrl, type SafeHtml } from './html';
import { fallbackUrl, srcSet } from '@/lib/images';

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

export function heroImg(o: HeroImageOptions): SafeHtml {
  const src = safeUrl(o.src);
  const set = srcSet(src, o.naturalWidth);
  return html`<img class="${o.className}" src="${fallbackUrl(src, o.naturalWidth)}"${set ? html` srcset="${set}" sizes="${o.sizes}"` : ''} alt="${o.alt}" width="${o.width}" height="${o.height}"${
    o.eager ? html` fetchpriority="high" loading="eager"` : html` loading="lazy" decoding="async"`
  }>`;
}
