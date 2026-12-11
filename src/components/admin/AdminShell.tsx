'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AdminIcon } from './AdminIcon';
import { AdminNav, pageTitle } from './AdminNav';

/** The 1600 px logo (1.5 MB), resized by the image optimizer for its 34 px slot. */
const logo = (w: number) => `/_next/image?url=%2Fassets%2Fkumaran_logo.png&w=${w}&q=75`;
const LOGO_48 = logo(48);
const LOGO_96 = logo(96);
const LOGO_128 = logo(128);

interface Props {
  email: string;
  /** The sign-out form (a server action), rendered by the server layout. */
  signOut: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Admin frame: dark sidebar (an off-canvas drawer below 1024 px), a slim top bar with the page
 * title, View site and Sign out, and the centred content column.
 * The drawer closes on link click, overlay click, Escape and navigation.
 */
export function AdminShell({ email, signOut, children }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) menuBtn.current?.focus();
  }, []);

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true);
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('adm-noscroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('adm-noscroll');
    };
  }, [open, close]);

  return (
    <div className={`adm-shell${open ? ' is-open' : ''}`}>
      <a className="adm-skip" href="#main">
        Skip to content
      </a>
      <aside className="adm-side" id="adm-drawer" aria-label="Admin menu">
        <div className="adm-side-head">
          <div className="adm-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO_96} srcSet={`${LOGO_48} 1x, ${LOGO_96} 2x, ${LOGO_128} 3x`} alt="" width={34} height={34} />
            <div>
              Kumaran Elite Travels<span>Website admin</span>
            </div>
          </div>
          <button ref={closeBtn} type="button" className="adm-icon-btn adm-drawer-close" aria-label="Close menu" onClick={() => close(true)}>
            <AdminIcon name="close" size={20} />
          </button>
        </div>
        <AdminNav onNavigate={() => close()} />
        <div className="adm-side-foot">
          <span className="adm-side-user">Signed in as {email}</span>
          <a href="/" target="_blank" rel="noopener" className="adm-side-link">
            <AdminIcon name="external" size={16} /> View website
          </a>
        </div>
      </aside>
      <div className="adm-overlay" aria-hidden="true" onClick={() => close(true)} />
      <div className="adm-body">
        <header className="adm-topbar">
          <button
            ref={menuBtn}
            type="button"
            className="adm-icon-btn adm-menu-btn"
            aria-label="Open menu"
            aria-controls="adm-drawer"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <AdminIcon name="menu" size={22} />
          </button>
          <span className="adm-topbar-title">{pageTitle(path)}</span>
          <div className="adm-topbar-actions">
            <a href="/" target="_blank" rel="noopener" className="adm-btn adm-btn--ghost adm-btn--sm">
              <AdminIcon name="external" size={16} />
              <span>
                View site<span className="adm-sr-only"> (opens in a new tab)</span>
              </span>
            </a>
            {signOut}
          </div>
        </header>
        <main className="adm-main" id="main">
          <div className="adm-container">{children}</div>
        </main>
      </div>
    </div>
  );
}
