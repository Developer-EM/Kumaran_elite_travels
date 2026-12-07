(function () {
  'use strict';

  // Contact settings are rendered by the server from the CMS (Contact settings).
  const WA_NUMBER = (document.body.dataset.whatsapp || '').replace(/D/g, '');
  const CONTACT_EMAIL = document.body.dataset.email || '';
  const CONTACT_PHONE = document.body.dataset.phone || '';

  // --- COPYRIGHT YEAR ---
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // --- MOBILE NAVIGATION ---
  const hamburger = document.getElementById('homeHamburger');
  const mobileMenu = document.getElementById('homeMobileMenu');
  const closeMenu = document.getElementById('homeCloseMenu');

  function openMobileMenu() {
    if (!mobileMenu) return;
    mobileMenu.classList.add('active', 'open');
    document.body.style.overflow = 'hidden';
    if (hamburger) hamburger.setAttribute('aria-expanded', 'true');
    if (closeMenu) closeMenu.focus();
  }

  function closeHomeMobile() {
    if (!mobileMenu || !mobileMenu.classList.contains('open')) return;
    mobileMenu.classList.remove('active', 'open');
    document.body.style.overflow = '';
    if (hamburger) {
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.focus();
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
  window.addEventListener(
    'scroll',
    function () {
      if (!homeNav) return;
      homeNav.classList.toggle('scrolled', window.scrollY > 20);
    },
    { passive: true }
  );

  // --- ENQUIRY MODAL LOGIC ---
  const enquiryModalBackdrop = document.getElementById('enquiryModalBackdrop');
  const enquiryModalClose = document.getElementById('enquiryModalClose');
  const enquiryForm = document.getElementById('enquiryForm');
  const enquirySideTab = document.getElementById('enquirySideTab');

  function openEnquiryModal(presetService, presetMessage) {
    if (!enquiryModalBackdrop) return;
    const svcSelect = document.getElementById('eq-service');
    const msgInput = document.getElementById('eq-msg');

    if (svcSelect && typeof presetService === 'string' && presetService) {
      const match = Array.from(svcSelect.options).find(
        (opt) => opt.text.toLowerCase() === presetService.toLowerCase() || opt.value.toLowerCase() === presetService.toLowerCase()
      );
      if (match) svcSelect.value = match.value || match.text;
    }
    if (msgInput && typeof presetMessage === 'string' && presetMessage) {
      msgInput.value = presetMessage;
    }

    enquiryModalBackdrop.classList.add('active');
    document.body.style.overflow = 'hidden';
    const nameInput = document.getElementById('eq-name');
    if (nameInput) setTimeout(() => nameInput.focus(), 100);
  }
  window.openEnquiryModal = openEnquiryModal;

  function closeEnquiryModal() {
    if (!enquiryModalBackdrop) return;
    enquiryModalBackdrop.classList.remove('active');
    document.body.style.overflow = '';
  }
  window.closeEnquiryModal = closeEnquiryModal;

  if (enquirySideTab) {
    enquirySideTab.addEventListener('click', () => openEnquiryModal());
  }
  if (enquiryModalClose) {
    enquiryModalClose.addEventListener('click', closeEnquiryModal);
  }
  if (enquiryModalBackdrop) {
    enquiryModalBackdrop.addEventListener('click', function (e) {
      if (e.target === enquiryModalBackdrop) closeEnquiryModal();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (enquiryModalBackdrop && enquiryModalBackdrop.classList.contains('active')) {
      closeEnquiryModal();
    }
    if (mobileMenu && mobileMenu.classList.contains('open')) {
      closeHomeMobile();
    }
  });

  if (enquiryForm) {
    enquiryForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const nameEl = document.getElementById('eq-name');
      const phoneEl = document.getElementById('eq-phone');
      const serviceEl = document.getElementById('eq-service');
      const msgEl = document.getElementById('eq-msg');

      const name = nameEl ? nameEl.value.trim() : '';
      const phone = phoneEl ? phoneEl.value.trim() : '';
      const service = serviceEl ? serviceEl.value : '';
      const msg = msgEl ? msgEl.value.trim() : '';

      let waText =
        'Hi Kumaran Elite Travels,%0A%0A' +
        '*Enquiry Details:*%0A' +
        '• *Name:* ' +
        encodeURIComponent(name) +
        '%0A' +
        '• *Phone:* ' +
        encodeURIComponent(phone) +
        '%0A' +
        '• *Service:* ' +
        encodeURIComponent(service || 'General Enquiry');

      if (msg) {
        waText += '%0A• *Message:* ' + encodeURIComponent(msg);
      }

      window.open('https://wa.me/' + WA_NUMBER + '?text=' + waText, '_blank', 'noopener,noreferrer');
      closeEnquiryModal();
      enquiryForm.reset();
    });
  }

  // Delegate enquiry trigger buttons with data-enquire-service / data-enquire-msg
  document.addEventListener('click', function (e) {
    const trigger = e.target.closest('[data-enquire-service], [data-enquire-msg]');
    if (!trigger) return;
    e.preventDefault();
    const svc = trigger.getAttribute('data-enquire-service') || '';
    const note = trigger.getAttribute('data-enquire-msg') || '';
    openEnquiryModal(svc, note);
  });

  // --- ANIMATED STATISTICS STRIP ---
  const statsStrip = document.getElementById('statsStrip');
  if (statsStrip) {
    let statsAnimated = false;
    const animateCounter = function (el) {
      const target = parseInt(el.getAttribute('data-target'), 10) || 0;
      const suffix = el.getAttribute('data-suffix') || '';
      const duration = 1500;
      const start = performance.now();

      function step(now) {
        const progress = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        const current = Math.floor(ease * target);
        el.textContent = current.toLocaleString('en-US') + suffix;
        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          el.textContent = target.toLocaleString('en-US') + suffix;
        }
      }
      requestAnimationFrame(step);
    };

    if ('IntersectionObserver' in window) {
      const statsObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !statsAnimated) {
              statsAnimated = true;
              statsStrip.querySelectorAll('.ss-number').forEach(animateCounter);
              statsObs.unobserve(statsStrip);
            }
          });
        },
        { threshold: 0.25 }
      );
      statsObs.observe(statsStrip);
    } else {
      statsStrip.querySelectorAll('.ss-number').forEach((el) => {
        const target = parseInt(el.getAttribute('data-target'), 10) || 0;
        const suffix = el.getAttribute('data-suffix') || '';
        el.textContent = target.toLocaleString('en-US') + suffix;
      });
    }
  }

  // --- GENERIC CATEGORY FILTER PILLS ---
  document.querySelectorAll('[data-filter-container]').forEach((container) => {
    const targetSelector = container.getAttribute('data-filter-container');
    const items = Array.from(document.querySelectorAll(targetSelector));
    const pills = Array.from(container.querySelectorAll('.filter-pill'));

    function applyFilter(filterKey) {
      pills.forEach((pill) => {
        const active = pill.getAttribute('data-filter') === filterKey;
        pill.classList.toggle('active', active);
        pill.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      items.forEach((item) => {
        const categories = (item.getAttribute('data-category') || '').split(/\s+/);
        const show = filterKey === 'all' || categories.includes(filterKey);
        item.classList.toggle('is-hidden', !show);
      });
    }

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        applyFilter(pill.getAttribute('data-filter') || 'all');
      });
    });
  });

  // --- HERO CATEGORY TABS: keyboard support (only tab lists marked data-tabs-keys) ---
  // Left/Right (and Up/Down) move to the previous/next tab and select it, Home/End jump to the
  // first/last; only the selected tab is in the Tab order (roving tabindex). Selecting a tab is
  // a click, so the filter above (and the package search status) run exactly as for a mouse.
  document.querySelectorAll('[data-tabs-keys]').forEach(function (list) {
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;
    function syncTabIndex() {
      tabs.forEach(function (t) {
        t.setAttribute('tabindex', t.getAttribute('aria-selected') === 'true' ? '0' : '-1');
      });
    }
    list.addEventListener('click', syncTabIndex); // runs after the tab's own click handler
    list.addEventListener('keydown', function (e) {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      let to = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = tabs.length - 1;
      if (to < 0) return;
      e.preventDefault();
      tabs[to].focus();
      tabs[to].click();
      tabs[to].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    syncTabIndex();
  });

  // --- PACKAGES SEARCH (from the home-page hero: /packages?search=<term>) ---
  // Every word of the term must appear in the card's name, destination or tags (case-insensitive).
  // Works together with the category pills above the grid.
  (function initPackageSearch() {
    const status = document.getElementById('packageSearchStatus');
    const cards = Array.from(document.querySelectorAll('.package-editorial-card'));
    if (!status || !cards.length) return;
    let term = '';
    try {
      term = (new URLSearchParams(window.location.search).get('search') || '').trim().slice(0, 100);
    } catch (e) {
      term = '';
    }
    if (!term) return;
    const words = term.toLowerCase().split(/\s+/);
    cards.forEach(function (card) {
      const text = card.getAttribute('data-search') || card.textContent.toLowerCase();
      const match = words.every(function (w) { return text.indexOf(w) !== -1; });
      card.classList.toggle('is-search-hidden', !match);
    });

    function update() {
      const shown = cards.filter(function (c) {
        return !c.classList.contains('is-hidden') && !c.classList.contains('is-search-hidden');
      }).length;
      status.textContent = '';
      status.append(
        shown === 0
          ? 'No packages match “' + term + '”. '
          : 'Showing ' + shown + (shown === 1 ? ' package' : ' packages') + ' for “' + term + '”. '
      );
      const all = document.createElement('a');
      all.href = '/packages';
      all.textContent = 'Show all packages';
      status.append(all);
      status.classList.toggle('is-empty', shown === 0);
      status.hidden = false;
    }
    update();
    const pills = document.querySelector('[data-filter-container=".package-editorial-card"]');
    if (pills) pills.addEventListener('click', update); // runs after the pill's own handler

    const list = document.getElementById('packages-list');
    if (list) list.scrollIntoView({ block: 'start', behavior: 'instant' }); // jump to the results
  })();

  // --- ABOUT BANNER SLIDESHOW ---
  // Crossfades every data-interval seconds, pauses on hover/focus and while the tab is hidden.
  // Slides after the first load only after the page has loaded. With reduced motion only the
  // first image shows (pages.css hides the rest) and nothing runs.
  (function initAboutSlideshow() {
    const media = document.getElementById('aboutBannerSlides');
    if (!media) return;
    const slides = Array.from(media.querySelectorAll('.about-banner-slide'));
    const dotsBox = media.parentElement.querySelector('.about-banner-dots');
    if (slides.length < 2 || !dotsBox) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dots = Array.from(dotsBox.querySelectorAll('.about-banner-dot'));
    const delay = Math.min(10, Math.max(3, Number(media.getAttribute('data-interval')) || 5)) * 1000;
    const banner = media.parentElement;
    let current = 0;
    let timer = null;
    let paused = false;

    function loadSlide(slide) {
      const img = slide.querySelector('img[data-src]');
      if (!img) return;
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
      img.removeAttribute('data-src');
      img.removeAttribute('data-srcset');
    }
    function loadAll() {
      slides.forEach(loadSlide);
    }
    if (document.readyState === 'complete') loadAll();
    else window.addEventListener('load', loadAll, { once: true });

    function show(index) {
      const next = (index + slides.length) % slides.length;
      if (next === current) return;
      loadSlide(slides[next]);
      slides[current].classList.remove('is-active');
      slides[current].setAttribute('aria-hidden', 'true');
      slides[next].classList.add('is-active');
      slides[next].removeAttribute('aria-hidden');
      dots[current].setAttribute('aria-pressed', 'false');
      dots[next].setAttribute('aria-pressed', 'true');
      current = next;
    }
    function stop() {
      clearInterval(timer);
      timer = null;
    }
    function start() {
      stop();
      if (!paused && !document.hidden) timer = setInterval(function () { show(current + 1); }, delay);
    }

    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () {
        show(i);
        start();
      });
    });
    // Arrow keys move between the dots (and slides).
    dotsBox.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const to = (current + (e.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length;
      show(to);
      dots[to].focus();
    });
    banner.addEventListener('mouseenter', function () { paused = true; stop(); });
    banner.addEventListener('mouseleave', function () { paused = false; start(); });
    banner.addEventListener('focusin', function () { paused = true; stop(); });
    banner.addEventListener('focusout', function (e) {
      if (banner.contains(e.relatedTarget)) return;
      paused = false;
      start();
    });
    document.addEventListener('visibilitychange', start);

    dotsBox.hidden = false;
    start();
  })();

  // --- CONTACT PAGE FORM VALIDATION & SUBMISSION ---
  const contactForm = document.getElementById('contactPageForm');
  if (contactForm) {
    const statusBox = document.getElementById('contactFormStatus');
    const emailBtn = document.getElementById('contactEmailBtn');

    function setError(fieldId, msg) {
      const input = document.getElementById(fieldId);
      const errEl = document.getElementById(fieldId + '-error');
      if (input) input.classList.toggle('is-invalid', Boolean(msg));
      if (errEl) errEl.textContent = msg || '';
    }

    function showStatus(text, isError) {
      if (!statusBox) return;
      statusBox.textContent = text;
      statusBox.className = 'cf-status is-visible ' + (isError ? 'cf-status--error' : 'cf-status--info');
    }

    function validateContactForm() {
      const name = (document.getElementById('cf-name')?.value || '').trim();
      const phone = (document.getElementById('cf-phone')?.value || '').trim();
      const email = (document.getElementById('cf-email')?.value || '').trim();
      const service = (document.getElementById('cf-service')?.value || '').trim();
      const message = (document.getElementById('cf-message')?.value || '').trim();

      let valid = true;

      if (name.length < 2) {
        setError('cf-name', 'Please enter your full name.');
        valid = false;
      } else {
        setError('cf-name', '');
      }

      const digits = phone.replace(/\D/g, '');
      if (digits.length < 10) {
        setError('cf-phone', 'Please enter a valid 10-digit phone number.');
        valid = false;
      } else {
        setError('cf-phone', '');
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError('cf-email', 'Please enter a valid email address.');
        valid = false;
      } else {
        setError('cf-email', '');
      }

      if (!service) {
        setError('cf-service', 'Please select a service.');
        valid = false;
      } else {
        setError('cf-service', '');
      }

      if (message.length < 5) {
        setError('cf-message', 'Please share brief trip or enquiry details.');
        valid = false;
      } else {
        setError('cf-message', '');
      }

      if (!valid) {
        showStatus('Please review the highlighted fields before sending your enquiry.', true);
        return null;
      }

      return { name, phone, email, service, message };
    }

    function buildWhatsAppMessage(data) {
      let text =
        'Hi Kumaran Elite Travels,%0A%0A' +
        '*Website Contact Enquiry:*%0A' +
        '• *Name:* ' + encodeURIComponent(data.name) + '%0A' +
        '• *Phone:* ' + encodeURIComponent(data.phone) + '%0A';
      if (data.email) {
        text += '• *Email:* ' + encodeURIComponent(data.email) + '%0A';
      }
      text +=
        '• *Service:* ' + encodeURIComponent(data.service) + '%0A' +
        '• *Details:* ' + encodeURIComponent(data.message);
      return 'https://wa.me/' + WA_NUMBER + '?text=' + text;
    }

    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const data = validateContactForm();
      if (!data) return;

      const waUrl = buildWhatsAppMessage(data);
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      showStatus(
        'WhatsApp has been opened with your enquiry details. If WhatsApp did not open, please use "Send via Email" or call ' + CONTACT_PHONE + '.',
        false
      );
    });

    if (emailBtn) {
      emailBtn.addEventListener('click', function () {
        const data = validateContactForm();
        if (!data) return;

        const subject = encodeURIComponent('Travel Enquiry - ' + data.service + ' (' + data.name + ')');
        const body = encodeURIComponent(
          'Name: ' + data.name + '\n' +
          'Phone: ' + data.phone + '\n' +
          (data.email ? 'Email: ' + data.email + '\n' : '') +
          'Service: ' + data.service + '\n\n' +
          'Message:\n' + data.message
        );
        window.location.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + subject + '&body=' + body;
        showStatus(
          'Your email app has been opened to send your enquiry to ' + CONTACT_EMAIL + '.',
          false
        );
      });
    }
  }

  // --- BACK TO TOP BUTTON ---
  const backToTopBtn = document.getElementById('backToTop');
  if (backToTopBtn) {
    window.addEventListener(
      'scroll',
      function () {
        backToTopBtn.classList.toggle('show', window.scrollY > 400);
      },
      { passive: true }
    );

    backToTopBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
})();
