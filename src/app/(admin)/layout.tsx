import type { Metadata } from 'next';
import './admin.css';

/**
 * Root layout for the admin area only. The public pages are route handlers that return the
 * preserved HTML directly, so nothing here (or in admin.css) can reach them.
 */
export const metadata: Metadata = {
  title: { default: 'Admin · Kumaran Elite Travels', template: '%s · Admin · Kumaran Elite Travels' },
  robots: { index: false, follow: false },
  icons: { icon: '/assets/kumaran_logo.png' },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions (e.g. Guidde) add attributes to <html> before React loads.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The website's font (Inter 400/500/600, same file as src/views/layout.ts); system fonts until it loads. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" />
      </head>
      <body className="adm">{children}</body>
    </html>
  );
}
