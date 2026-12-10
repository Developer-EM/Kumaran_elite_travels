/**
 * Gallery page (src/views/pages/gallery.ts): the full-screen photo viewer, "Load more", and the
 * shape of photos whose size the server could not read. Nothing is built until a photo is opened.
 */
(function () {
  'use strict';

  const grid = document.querySelector('.gl-mosaic');
  if (!grid) return;
  const photos = Array.from(grid.querySelectorAll('[data-gl-photo]'));

  // Size unknown to the server: the tile takes the photo's shape once it has loaded.
  grid.querySelectorAll('.gl-unsized').forEach(function (tile) {
    const img = tile.querySelector('img');
    const fit = function () {
      if (!img.naturalWidth) return;
      tile.style.setProperty('--ratio', img.naturalWidth + ' / ' + img.naturalHeight);
      tile.style.setProperty('--rows', Math.ceil((img.naturalHeight / img.naturalWidth) * 100));
    };
    if (img.complete) fit();
    img.addEventListener('load', fit);
  });

  // ---- Load more -------------------------------------------------------------------------------
  const more = document.querySelector('[data-gl-more]');
  if (more) {
    more.addEventListener('click', function () {
      const step = Number(more.getAttribute('data-gl-more'));
      const next = Array.from(grid.querySelectorAll('.gl-tile[hidden]')).slice(0, step);
      next.forEach(function (tile) {
        tile.hidden = false;
      });
      if (next[0]) next[0].querySelector('button').focus({ preventScroll: true });
      if (!grid.querySelector('.gl-tile[hidden]')) more.parentNode.remove();
    });
  }

  // ---- Photo viewer ----------------------------------------------------------------------------
  const FADE_MS = 200;
  const SWIPE_PX = 45;
  const icon = function (d) {
    return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
  };
  let box = null; // the dialog and its parts, made on first use
  let list = [];
  let index = 0;
  let opener = null;
  let current = null; // the <img> on show

  function build() {
    const root = document.createElement('div');
    root.className = 'gl-box';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Photo viewer');
    root.tabIndex = -1;
    root.hidden = true;
    root.innerHTML =
      '<div class="gl-box-stage"><span class="gl-box-spinner" aria-hidden="true"></span><p class="gl-box-error" role="alert"></p></div>' +
      '<div class="gl-box-info" aria-live="polite"><p class="gl-box-count"></p><p class="gl-box-caption"></p></div>' +
      '<button type="button" class="gl-box-btn gl-box-prev" aria-label="Previous photo">' + icon('M15 5l-7 7 7 7') + '</button>' +
      '<button type="button" class="gl-box-btn gl-box-next" aria-label="Next photo">' + icon('M9 5l7 7-7 7') + '</button>' +
      '<button type="button" class="gl-box-btn gl-box-close" aria-label="Close photo viewer">' + icon('M6 6l12 12M18 6L6 18') + '</button>';
    document.body.appendChild(root);
    const part = function (name) {
      return root.querySelector('.gl-box-' + name);
    };
    box = { root: root, stage: part('stage'), error: part('error'), count: part('count'), caption: part('caption'), prev: part('prev'), next: part('next'), close: part('close') };

    box.prev.addEventListener('click', function () {
      go(-1);
    });
    box.next.addEventListener('click', function () {
      go(1);
    });
    // Anywhere but the photo, its caption and the arrows closes (the X included).
    root.addEventListener('click', function (e) {
      if (e.target.closest('.gl-box-close') || !e.target.closest('img, button, .gl-box-caption, .gl-box-error')) close();
    });

    let touch = null;
    root.addEventListener(
      'touchstart',
      function (e) {
        touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      },
      { passive: true },
    );
    root.addEventListener(
      'touchmove',
      function (e) {
        // The page behind stays put (iOS scrolls it otherwise); zooming with two fingers works.
        if (e.touches.length > 1) touch = null;
        else if (e.cancelable && !(window.visualViewport && window.visualViewport.scale > 1.01)) e.preventDefault();
      },
      { passive: false },
    );
    root.addEventListener('touchend', function (e) {
      if (!touch || (window.visualViewport && window.visualViewport.scale > 1.01)) return;
      const dx = e.changedTouches[0].clientX - touch.x;
      const dy = e.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      e.preventDefault(); // no click after a swipe
      go(dx < 0 ? 1 : -1);
    });
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'Tab') {
      const stops = [box.prev, box.next, box.close].filter(function (b) {
        return !b.hidden;
      });
      const at = stops.indexOf(document.activeElement);
      stops[(at + (e.shiftKey ? (at < 0 ? 0 : -1) : 1) + stops.length) % stops.length].focus();
    } else return;
    e.preventDefault();
  }

  function open(button, photosToShow) {
    if (!box) build();
    opener = button;
    list = photosToShow;
    index = list.indexOf(button);
    const single = list.length < 2;
    box.prev.hidden = box.next.hidden = box.count.hidden = single;
    box.root.hidden = false;
    if (window.innerWidth > document.documentElement.clientWidth) document.documentElement.classList.add('gl-gutter');
    document.documentElement.classList.add('gl-locked');
    document.addEventListener('keydown', onKey);
    show(0);
    box.close.focus({ preventScroll: true });
    void box.root.offsetWidth; // start the fade from the hidden state
    box.root.classList.add('is-open');
  }

  function close() {
    document.removeEventListener('keydown', onKey);
    box.root.classList.remove('is-open');
    document.documentElement.classList.remove('gl-locked', 'gl-gutter');
    if (opener) opener.focus({ preventScroll: true });
    opener = null;
    setTimeout(function () {
      if (opener) return; // opened again meanwhile
      box.root.hidden = true;
      if (current) current.remove();
      current = null;
    }, FADE_MS);
  }

  function go(step) {
    if (list.length < 2) return;
    index = (index + step + list.length) % list.length;
    show(step);
  }

  function show(step) {
    const b = list[index];
    const title = b.getAttribute('data-title');
    const text = b.getAttribute('data-caption');
    box.count.textContent = index + 1 + ' / ' + list.length;
    box.caption.textContent = [title, text].filter(Boolean).join(' — ');
    box.error.textContent = '';
    box.root.classList.add('is-loading');

    const old = current;
    if (old) {
      old.classList.remove('is-in');
      old.style.setProperty('--from', -step * 40 + 'px');
      setTimeout(function () {
        old.remove();
      }, FADE_MS);
    }
    const img = document.createElement('img');
    current = img;
    img.className = 'gl-box-img';
    img.alt = b.getAttribute('data-alt') || '';
    img.decoding = 'async';
    img.fetchPriority = 'high';
    img.style.setProperty('--from', step * 40 + 'px');
    img.onload = function () {
      if (img !== current) return;
      box.root.classList.remove('is-loading');
      void img.offsetWidth;
      img.classList.add('is-in');
      // The neighbours, once this one is there.
      [1, -1].forEach(function (d) {
        if (list.length > 1) new Image().src = list[(index + d + list.length) % list.length].getAttribute('data-full');
      });
    };
    img.onerror = function () {
      if (img !== current) return;
      box.root.classList.remove('is-loading');
      img.remove();
      current = null;
      box.error.textContent = 'Image could not be loaded';
    };
    img.src = b.getAttribute('data-full');
    box.stage.appendChild(img);
  }

  grid.addEventListener('click', function (e) {
    const b = e.target.closest('.gl-open');
    // The cover picture is not one of the gallery photos: it opens on its own.
    if (b) open(b, photos.indexOf(b) < 0 ? [b] : photos);
  });
})();
