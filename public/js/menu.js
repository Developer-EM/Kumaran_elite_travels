/**
 * Mobile menu (under 1024 px), shared by every page (loaded by the layout for all of them).
 * Markup: src/views/layout.ts (#homeHamburger, #homeMobileMenu). Styles: home.css.
 *
 * The hamburger toggles a full-width panel that sits right below the sticky header; while it is
 * open the hamburger shows a close icon. It closes on: the hamburger, a link, a tap outside it,
 * Escape, leaving the page (so a page restored with Back never comes back locked), and widening
 * the window to the desktop layout. While it is open the page behind does not scroll.
 */
(function () {
  'use strict';

  const hamburger = document.getElementById('homeHamburger');
  const menu = document.getElementById('homeMobileMenu');
  const nav = document.getElementById('homeNav');
  if (!hamburger || !menu) return;

  const root = document.documentElement;
  const DESKTOP = window.matchMedia('(min-width: 1024px)');

  function isOpen() {
    return menu.classList.contains('open');
  }

  // The panel starts at the header's bottom edge (the header is sticky, so this is its height
  // once the page has scrolled, or its full offset at the very top).
  function placePanel() {
    const bottom = nav ? Math.max(0, Math.round(nav.getBoundingClientRect().bottom)) : 0;
    root.style.setProperty('--ket-menu-top', bottom + 'px');
  }

  // iOS Safari ignores overflow: hidden for touch scrolling: block touch moves outside the panel.
  function blockScroll(e) {
    if (!menu.contains(e.target)) e.preventDefault();
  }

  function open() {
    if (isOpen()) return;
    placePanel();
    menu.classList.add('open', 'active');
    root.classList.add('ket-menu-open');
    document.addEventListener('touchmove', blockScroll, { passive: false });
    hamburger.setAttribute('aria-expanded', 'true');
    hamburger.setAttribute('aria-label', 'Close menu');
    menu.scrollTop = 0;
  }

  function close(returnFocus) {
    if (!isOpen()) return;
    menu.classList.remove('open', 'active');
    root.classList.remove('ket-menu-open');
    document.removeEventListener('touchmove', blockScroll, { passive: false });
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.setAttribute('aria-label', 'Open menu');
    if (returnFocus) hamburger.focus();
  }
  // Other scripts may close the menu (kept from the earlier page scripts).
  window.closeHomeMobile = function () {
    close(true);
  };

  hamburger.addEventListener('click', function () {
    if (isOpen()) close(true);
    else open();
  });

  // A link: close, then the browser navigates.
  menu.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', function () {
      close(false);
    });
  });

  // "Enquire Now" in the panel: close the menu (focus back on the hamburger), then open the
  // enquiry popup (enquiry.js), which returns focus to the hamburger when it closes.
  const enquire = document.getElementById('menuEnquireBtn');
  if (enquire) {
    enquire.addEventListener('click', function () {
      close(true);
      if (window.openEnquiryModal) window.openEnquiryModal('', '', '');
    });
  }

  // A tap or click outside the panel and the hamburger.
  document.addEventListener('click', function (e) {
    if (!isOpen()) return;
    if (menu.contains(e.target) || hamburger.contains(e.target)) return;
    close(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) close(true);
  });

  window.addEventListener('resize', function () {
    if (!isOpen()) return;
    if (DESKTOP.matches) close(false);
    else placePanel();
  });

  // Leaving the page (link, Back, Forward): never keep it open or the page locked.
  window.addEventListener('pagehide', function () {
    close(false);
  });
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) close(false);
  });
})();
