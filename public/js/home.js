(function () {
  'use strict';

  // Contact settings are rendered by the server from the CMS (Contact settings).
  const WA_NUMBER = (document.body.dataset.whatsapp || '').replace(/D/g, '');

  // Escapes CMS text before it is placed into innerHTML.
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // --- COPYRIGHT YEAR ---
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // --- MOBILE NAVIGATION ---
  const hamburger = document.getElementById('homeHamburger');
  const mobileMenu = document.getElementById('homeMobileMenu');
  const closeMenu = document.getElementById('homeCloseMenu');

  function openMobileMenu() {
    if (mobileMenu) {
      mobileMenu.classList.add('active');
      mobileMenu.classList.add('open');
      document.body.style.overflow = 'hidden';
      if (hamburger) hamburger.setAttribute('aria-expanded', 'true');
      if (closeMenu) closeMenu.focus();
    }
  }

  function closeHomeMobile() {
    if (mobileMenu && mobileMenu.classList.contains('open')) {
      mobileMenu.classList.remove('active');
      mobileMenu.classList.remove('open');
      document.body.style.overflow = '';
      if (hamburger) {
        hamburger.setAttribute('aria-expanded', 'false');
        hamburger.focus();
      }
    }
  }
  window.closeHomeMobile = closeHomeMobile;

  if (hamburger) hamburger.addEventListener('click', openMobileMenu);
  if (closeMenu) closeMenu.addEventListener('click', closeHomeMobile);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeHomeMobile();
  });
  if (mobileMenu) {
    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeHomeMobile);
    });
  }

  const enquirySideTab = document.getElementById('enquirySideTab');
  if (enquirySideTab) enquirySideTab.addEventListener('click', openEnquiryModal);

  // --- ANNOUNCEMENT BAR: dismiss for this browser session (see renderAnnouncement) ---
  (function initAnnouncement() {
    const bar = document.getElementById('ketAnnouncement');
    const close = document.getElementById('ketAnnouncementClose');
    if (!bar || !close) return;
    close.addEventListener('click', function () {
      try {
        sessionStorage.setItem('ket-ann-dismissed', bar.getAttribute('data-key') || '');
      } catch (e) {
        /* storage blocked: hide for this page view only */
      }
      bar.remove();
      document.body.classList.remove('has-announcement');
      const logo = document.querySelector('.nav-logo');
      if (logo) logo.focus();
    });
  })();

  // --- STICKY NAV SCROLL SHADOW ---
  const homeNav = document.getElementById('homeNav');
  window.addEventListener('scroll', function () {
    if (!homeNav) return;
    if (window.scrollY > 20) {
      homeNav.classList.add('scrolled');
    } else {
      homeNav.classList.remove('scrolled');
    }
  }, { passive: true });

  // --- ENQUIRY MODAL LOGIC ---
  const enquiryModalBackdrop = document.getElementById('enquiryModalBackdrop');
  const enquiryModalClose = document.getElementById('enquiryModalClose');
  const enquiryForm = document.getElementById('enquiryForm');

  function openEnquiryModal() {
    if (enquiryModalBackdrop) {
      enquiryModalBackdrop.classList.add('active');
      document.body.style.overflow = 'hidden';
      const nameInput = document.getElementById('eq-name');
      if (nameInput) setTimeout(() => nameInput.focus(), 100);
    }
  }
  window.openEnquiryModal = openEnquiryModal;

  function closeEnquiryModal() {
    if (enquiryModalBackdrop) {
      enquiryModalBackdrop.classList.remove('active');
      document.body.style.overflow = '';
    }
  }
  window.closeEnquiryModal = closeEnquiryModal;

  if (enquiryModalClose) enquiryModalClose.addEventListener('click', closeEnquiryModal);

  if (enquiryModalBackdrop) {
    enquiryModalBackdrop.addEventListener('click', function (e) {
      if (e.target === enquiryModalBackdrop) closeEnquiryModal();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && enquiryModalBackdrop && enquiryModalBackdrop.classList.contains('active')) {
      closeEnquiryModal();
    }
  });

  if (enquiryForm) {
    enquiryForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const name = document.getElementById('eq-name') ? document.getElementById('eq-name').value.trim() : '';
      const phone = document.getElementById('eq-phone') ? document.getElementById('eq-phone').value.trim() : '';
      const service = document.getElementById('eq-service') ? document.getElementById('eq-service').value : '';
      const msg = document.getElementById('eq-msg') ? document.getElementById('eq-msg').value.trim() : '';

      let waText = 'Hi Kumaran Elite Travels,%0A%0A' +
        '*Enquiry Details:*%0A' +
        '• *Name:* ' + encodeURIComponent(name) + '%0A' +
        '• *Phone:* ' + encodeURIComponent(phone) + '%0A' +
        '• *Service:* ' + encodeURIComponent(service || 'General Enquiry');

      if (msg) {
        waText += '%0A• *Message:* ' + encodeURIComponent(msg);
      }

      const waUrl = 'https://wa.me/' + WA_NUMBER + '?text=' + waText;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      closeEnquiryModal();
      enquiryForm.reset();
    });
  }

  // --- HERO SEARCH: /packages?search=<term> (trimmed, encoded); an empty search does nothing ---
  (function initHeroSearch() {
    const form = document.getElementById('heroSearch');
    const input = document.getElementById('heroSearchInput');
    if (!form || !input) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const term = input.value.trim();
      if (!term) {
        input.value = '';
        input.focus();
        return;
      }
      window.location.href = '/packages?search=' + encodeURIComponent(term);
    });
  })();

  // --- OUR SERVICES 3-TAB FILTER (All, Travels, Tours) ---
  const svcTabs = Array.from(document.querySelectorAll('.svc-tab'));
  const svcCards = Array.from(document.querySelectorAll('#services-grid .svc-card'));

  function filterServices(filterName) {
    svcTabs.forEach((tab) => {
      const isSelected = tab.getAttribute('data-filter') === filterName;
      tab.classList.toggle('active', isSelected);
      tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    // Rules:
    // 'all': Maximum 3 cards from existing service categories
    // 'travels': Maximum 3 cards of travels category
    // 'tours': Maximum 3 cards of tours category
    let count = 0;
    svcCards.forEach((card) => {
      const cat = card.getAttribute('data-category');
      let show = false;

      if (filterName === 'all') {
        if (count < 3) {
          show = true;
          count++;
        }
      } else if (filterName === 'travels') {
        if (cat === 'travels' && count < 3) {
          show = true;
          count++;
        }
      } else if (filterName === 'tours') {
        if (cat === 'tours' && count < 3) {
          show = true;
          count++;
        }
      }

      if (show) {
        card.classList.remove('svc-hidden');
        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
      } else {
        card.classList.add('svc-hidden');
      }
    });
  }

  svcTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const filter = tab.getAttribute('data-filter');
      filterServices(filter);
      // Phones: the cards are a sideways scroller — start the new set from its first card.
      const grid = document.getElementById('services-grid');
      if (grid) grid.scrollLeft = 0;
    });
  });
  // Initial state: 'all' filter with max 3 cards
  filterServices('all');

  // --- CURATED PACKAGES LIMITS & TOGGLE ---
  (function initPackageVisibility() {
    const pkgGrid = document.getElementById('pkgGrid');
    const toggleBtn = document.getElementById('pkgToggleBtn');
    if (!pkgGrid || !toggleBtn) return;

    const cards = Array.from(pkgGrid.querySelectorAll('.pkg-card'));
    const totalCards = cards.length;
    let isExpanded = false;

    function getInitialLimit() {
      const width = window.innerWidth;
      if (width <= 600) return 3; // Mobile: 3 packages
      if (width <= 1024) return 4; // Tablet: 4 packages
      return 6; // Desktop: 6 packages
    }

    function updateCardVisibility() {
      const limit = getInitialLimit();
      const btnText = toggleBtn.querySelector('.btn-text');
      const icon = toggleBtn.querySelector('.toggle-icon');

      if (isExpanded) {
        cards.forEach((card) => {
          card.classList.remove('pkg-hidden');
          card.style.opacity = '1';
          card.style.transform = 'translateY(0)';
        });
        if (btnText) btnText.textContent = 'Show Less';
        if (icon) icon.className = 'fas fa-chevron-up toggle-icon';
        toggleBtn.setAttribute('aria-expanded', 'true');
      } else {
        cards.forEach((card, idx) => {
          if (idx >= limit) {
            card.classList.add('pkg-hidden');
          } else {
            card.classList.remove('pkg-hidden');
          }
        });
        if (btnText) btnText.textContent = 'View More Packages';
        if (icon) icon.className = 'fas fa-chevron-down toggle-icon';
        toggleBtn.setAttribute('aria-expanded', 'false');
      }

      if (totalCards <= limit && !isExpanded) {
        toggleBtn.style.display = 'none';
      } else {
        toggleBtn.style.display = 'inline-flex';
      }
    }

    toggleBtn.addEventListener('click', () => {
      isExpanded = !isExpanded;
      updateCardVisibility();
      if (!isExpanded) {
        const pkgSection = document.getElementById('packages');
        if (pkgSection) pkgSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!isExpanded) updateCardVisibility();
      }, 150);
    });

    updateCardVisibility();
  })();

  // --- HANGING POLAROID LINE CAROUSEL (Vanilla JS Physics Simulation) ---
  (function initPolaroidCarousel() {
    const stage = document.getElementById('polaroidStage');
    const container = document.getElementById('polaroidCards');
    const pathEl = document.getElementById('polaroidStringPath');
    const capEl = document.getElementById('polaroidCaption');
    const ariaLive = document.getElementById('polAriaLive');
    const bgEl = document.getElementById('galleryBg');

    if (!stage || !container || !pathEl) return;

    // Slides come from the CMS gallery (rendered as JSON by the server).
    let slides = [];
    try {
      const dataEl = document.getElementById('polaroidData');
      slides = dataEl ? JSON.parse(dataEl.textContent || '[]') : [];
    } catch (_) {
      slides = [];
    }
    if (!slides.length) return;

    const n = slides.length;
    let active = 0;
    let cardWidth = 260;
    let sag = 44;
    let swing = 1;
    const autoplayDuration = 4500;

    function clamp(v, a, b) {
      return Math.min(b, Math.max(a, v));
    }

    function stringY(x, w, y0, sagVal) {
      const t = clamp(x / w, 0, 1);
      return y0 + 4 * sagVal * t * (1 - t);
    }

    function springStep(x, v, target, dt, k = 70) {
      const c = 2 * Math.sqrt(k);
      const nv = v + (k * (target - x) - c * v) * dt;
      return [x + nv * dt, nv];
    }

    function swingStep(a, w, lineVel, dt, gain) {
      const nw = w + (-38 * a - 4.2 * w + lineVel * 0.0034 * gain) * dt;
      return [clamp(a + nw * dt, -0.6, 0.6), nw];
    }

    function nearestAt(off, spacing, count) {
      return clamp(Math.round(off / spacing), 0, Math.max(0, count - 1));
    }

    // Build DOM elements for each card
    container.innerHTML = '';
    const cardElements = [];
    slides.forEach((slide, i) => {
      const card = document.createElement('div');
      card.className = 'pl-card';
      card.setAttribute('data-i', i);
      card.setAttribute('data-on', i === 0 ? '1' : '0');

      card.innerHTML =
        '<div class="pl-print">' +
        '<div class="pl-shot"><img src="' + esc(slide.image) + '" alt="' + esc(slide.title) + '" draggable="false"></div>' +
        '<div class="pl-note">' + esc(slide.title) + '</div>' +
        '</div>' +
        '<div class="pl-peg"></div>';

      container.appendChild(card);
      cardElements.push(card);
    });

    let size = { w: stage.clientWidth || 1000, h: stage.clientHeight || 520, cw: cardWidth };
    let spacing = size.cw * 1.08;

    const sim = {
      off: 0,
      vel: 0,
      target: 0,
      a: new Array(n).fill(0),
      w: new Array(n).fill(0)
    };

    let drag = null;
    let lastTouch = performance.now();
    let activeIdx = 0;

    function updateSize() {
      const r = stage.getBoundingClientRect();
      const isMobile = r.width < 600;
      const maxCw = isMobile ? Math.min(210, r.width * 0.58) : 260;
      const cw = Math.round(Math.max(160, Math.min(maxCw, r.width * 0.45, r.height * 0.48)));
      sag = isMobile ? 32 : 44;
      swing = isMobile ? 0.6 : 1;
      size = { w: r.width, h: r.height, cw };
      spacing = size.cw * 1.08;
      stage.style.setProperty('--pl-cw', cw + 'px');
      sim.target = activeIdx * spacing;
      sim.off = activeIdx * spacing;
    }

    const ro = new ResizeObserver(() => updateSize());
    ro.observe(stage);
    updateSize();

    function updateCaption(idx) {
      const s = slides[idx] || {};
      if (capEl) {
        capEl.innerHTML =
          '<div class="pol-cap-title">' + esc(s.title) + '</div>' +
          '<div class="pol-cap-sub">' + esc(s.caption) + '</div>';
      }
      if (ariaLive) {
        ariaLive.textContent = 'Slide ' + (idx + 1) + ' of ' + n + ': ' + (s.title || '');
      }
      updateBackground(idx);
    }

    // Blurred background (admin setting): two stacked layers; the hidden one loads the new
    // photo's small resized copy, then the two swap with a CSS crossfade.
    const bgLayers = bgEl ? Array.from(bgEl.querySelectorAll('.gallery-bg-img')) : [];
    let bgIdx = 0;
    let bgFront = 0;
    function updateBackground(idx) {
      if (bgLayers.length < 2 || idx === bgIdx) return;
      const s = slides[idx] || {};
      if (!s.bg) return;
      bgIdx = idx;
      const next = bgLayers[1 - bgFront];
      let done = false;
      const show = () => {
        if (done || bgIdx !== idx) return; // shown already, or a newer photo was chosen meanwhile
        done = true;
        next.onload = null;
        next.classList.add('is-on');
        bgLayers[bgFront].classList.remove('is-on');
        bgFront = 1 - bgFront;
      };
      next.onload = show;
      if (s.bgSet) {
        next.sizes = '100vw';
        next.srcset = s.bgSet;
      } else {
        next.removeAttribute('srcset');
      }
      next.src = s.bg;
      if (next.complete && next.naturalWidth) show();
    }

    updateCaption(0);

    function goTo(i) {
      sim.target = clamp(i, 0, n - 1) * spacing;
    }

    function stepDir(dir) {
      lastTouch = performance.now();
      goTo(clamp(activeIdx + dir, 0, n - 1));
    }

    stage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepDir(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepDir(-1);
      }
    });

    // Pointer Dragging
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.polaroid-bar')) return;
      lastTouch = performance.now();
      drag = {
        x: e.clientX,
        off: sim.off,
        lx: e.clientX,
        lt: e.timeStamp,
        v: 0,
        moved: false
      };
    });

    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) {
        drag.moved = true;
        stage.setAttribute('data-drag', '1');
        try { stage.setPointerCapture(e.pointerId); } catch (_) { }
      }
      if (!drag.moved) return;

      const dt = Math.max(1, e.timeStamp - drag.lt);
      drag.v = 0.7 * ((e.clientX - drag.lx) / dt) + 0.3 * drag.v;
      drag.lx = e.clientX;
      drag.lt = e.timeStamp;

      const max = (n - 1) * spacing;
      let off = drag.off - dx;
      if (off < 0) off *= 0.35;
      if (off > max) off = max + (off - max) * 0.35;
      sim.off = off;
    });

    function onPointerEnd(e) {
      if (!drag) return;
      const currentDrag = drag;
      drag = null;
      lastTouch = performance.now();

      if (currentDrag.moved) {
        stage.setAttribute('data-drag', '0');
        sim.vel = -currentDrag.v * 1000;
        goTo(nearestAt(sim.off - currentDrag.v * 180, spacing, n));
        return;
      }

      const card = e.target.closest('[data-i]');
      if (card) {
        goTo(Number(card.getAttribute('data-i')));
      }
    }

    stage.addEventListener('pointerup', onPointerEnd);
    stage.addEventListener('pointercancel', onPointerEnd);

    // Autoplay
    setInterval(() => {
      if (document.hidden || drag || (performance.now() - lastTouch < autoplayDuration)) return;
      goTo(activeIdx >= n - 1 ? 0 : activeIdx + 1);
    }, autoplayDuration);

    // Simulation Render Loop
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = true;
    let prevTime = performance.now();

    function renderFrame(now) {
      if (!visible) {
        requestAnimationFrame(renderFrame);
        return;
      }
      const dt = Math.min(0.033, (now - prevTime) / 1000);
      prevTime = now;

      const { w, h, cw } = size;
      const y0 = Math.max(36, h * 0.16);

      let lineVel = 0;
      if (drag && drag.moved) {
        lineVel = drag.v * 1000;
      } else {
        const before = sim.off;
        [sim.off, sim.vel] = springStep(sim.off, sim.vel, sim.target, dt);
        lineVel = -(sim.off - before) / Math.max(dt, 1e-3);
      }

      const g = reduceMotion ? 0 : swing;
      const near = nearestAt(sim.off, spacing, n);

      for (let i = 0; i < n; i++) {
        const el = cardElements[i];
        if (!el) continue;
        const x = w / 2 + i * spacing - sim.off;

        if (x < -cw * 1.5 || x > w + cw * 1.5) {
          el.style.visibility = 'hidden';
          continue;
        }
        el.style.visibility = 'visible';

        let a = sim.a[i] || 0;
        let av = sim.w[i] || 0;
        [a, av] = swingStep(a, av, lineVel, dt, g);
        if (g) a += Math.sin(now / 1300 + i * 1.7) * 0.0009 * g;
        sim.a[i] = a;
        sim.w[i] = av;

        const y = stringY(x, w, y0, sag) - 6;
        el.style.transform = 'translate(' + (x - cw / 2).toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + a.toFixed(4) + 'rad)';
        el.style.zIndex = String(i === near ? n + 2 : n - Math.abs(i - near));
        el.setAttribute('data-on', i === near ? '1' : '0');
      }

      pathEl.setAttribute('d', 'M0 ' + y0 + ' Q' + w / 2 + ' ' + (y0 + 2 * sag) + ' ' + w + ' ' + y0);

      if (near !== activeIdx) {
        activeIdx = near;
        updateCaption(near);
      }

      requestAnimationFrame(renderFrame);
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
      });
      io.observe(stage);
    }
    requestAnimationFrame(renderFrame);
  })();

  // --- OUR FLEET: mouse drag-to-scroll (the row has no visible scrollbar; touch and trackpads
  // scroll it natively, so this only handles a mouse) ---
  (function initFleetDrag() {
    const row = document.querySelector('.fleet-grid-new');
    if (!row) return;
    let start = null;
    let dragged = false;
    row.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || row.scrollWidth <= row.clientWidth) return;
      start = { x: e.clientX, left: row.scrollLeft };
      dragged = false;
    });
    row.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        row.classList.add('is-dragging');
        try { row.setPointerCapture(e.pointerId); } catch (_) { }
      }
      if (dragged) row.scrollLeft = start.left - dx;
    });
    function end() {
      if (!start) return;
      start = null;
      row.classList.remove('is-dragging');
    }
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    // A drag must not also open the card's link.
    row.addEventListener('click', (e) => {
      if (dragged) {
        e.preventDefault();
        dragged = false;
      }
    }, true);
    row.addEventListener('dragstart', (e) => e.preventDefault());
  })();

  // --- CUSTOMER REVIEWS SLIDING CAROUSEL ---
  (function initReviewsCarousel() {
    const track = document.getElementById('reviewsTrack');
    const prevBtn = document.getElementById('reviewPrev');
    const nextBtn = document.getElementById('reviewNext');
    const dots = Array.from(document.querySelectorAll('#reviewDots span'));
    if (!track) return;

    const slides = Array.from(track.querySelectorAll('.review-slide'));
    const total = slides.length;
    let current = 0;
    let autoInterval = null;

    function getMaxIndex() {
      return window.innerWidth <= 900 ? total - 1 : Math.max(0, total - 2);
    }

    function updateReviewView() {
      const maxIdx = getMaxIndex();
      current = Math.min(current, maxIdx);
      const slideWidth = slides[0] ? slides[0].offsetWidth : 0;
      const gap = 24;
      const offset = current * (slideWidth + gap);
      track.style.transform = 'translateX(-' + offset + 'px)';

      dots.forEach((dot, idx) => {
        dot.classList.toggle('active', idx === current);
      });
    }

    function nextReview() {
      const maxIdx = getMaxIndex();
      current = current >= maxIdx ? 0 : current + 1;
      updateReviewView();
    }

    function prevReview() {
      const maxIdx = getMaxIndex();
      current = current <= 0 ? maxIdx : current - 1;
      updateReviewView();
    }

    function startAuto() {
      stopAuto();
      autoInterval = setInterval(nextReview, 5500);
    }

    function stopAuto() {
      if (autoInterval) {
        clearInterval(autoInterval);
        autoInterval = null;
      }
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        nextReview();
        startAuto();
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        prevReview();
        startAuto();
      });
    }

    dots.forEach((dot, idx) => {
      dot.addEventListener('click', () => {
        current = idx;
        updateReviewView();
        startAuto();
      });
    });

    track.addEventListener('mouseenter', stopAuto);
    track.addEventListener('mouseleave', startAuto);

    // Touch swipe support for reviews
    let touchStartX = 0;
    let touchEndX = 0;
    track.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
      stopAuto();
    }, { passive: true });

    track.addEventListener('touchend', (e) => {
      touchEndX = e.changedTouches[0].screenX;
      if (touchStartX - touchEndX > 45) {
        nextReview();
      } else if (touchEndX - touchStartX > 45) {
        prevReview();
      }
      startAuto();
    }, { passive: true });

    window.addEventListener('resize', updateReviewView);
    updateReviewView();
    startAuto();
  })();

  // --- BACK TO TOP BUTTON ---
  const backToTopBtn = document.getElementById('backToTop');
  if (backToTopBtn) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 400) {
        backToTopBtn.classList.add('show');
      } else {
        backToTopBtn.classList.remove('show');
      }
    }, { passive: true });

    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // --- SCROLL ENTRANCE ANIMATIONS ---
  const animatedCards = document.querySelectorAll('.dest-item, .fleet-item, .pkg-card');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.style.opacity = '1';
          entry.target.style.transform = 'translateY(0)';
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });

    animatedCards.forEach((card) => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(16px)';
      card.style.transition = 'opacity 0.45s ease, transform 0.45s ease';
      obs.observe(card);
    });
  }

})();
