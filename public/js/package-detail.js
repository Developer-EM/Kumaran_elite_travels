/**
 * Package detail page (src/views/pages/package-detail.ts): the thumbnails under the main image
 * switch the main image. Only present when the package has more than one image.
 */
(function () {
  'use strict';

  const gallery = document.querySelector('[data-pkd-gallery]');
  if (!gallery) return;
  const main = gallery.querySelector('.pkd-main-img');
  const thumbs = Array.prototype.slice.call(gallery.querySelectorAll('.pkd-thumb'));
  if (!main || !thumbs.length) return;

  thumbs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const img = btn.querySelector('img');
      if (!img) return;
      // The thumbnail carries the same image (src + srcset); the main image uses its own sizes.
      main.removeAttribute('srcset');
      if (img.getAttribute('srcset')) main.setAttribute('srcset', img.getAttribute('srcset'));
      main.src = img.getAttribute('src');
      main.alt = btn.getAttribute('data-alt') || '';
      thumbs.forEach(function (t) {
        t.setAttribute('aria-pressed', t === btn ? 'true' : 'false');
      });
    });
  });
})();
