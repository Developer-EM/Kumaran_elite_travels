import type { NextConfig } from 'next';

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').host;
  } catch {
    return '';
  }
})();

/**
 * Content-Security-Policy. Public pages load Google Fonts, Font Awesome (cdnjs) and the
 * Google Maps embed; images may come from Supabase Storage. Next.js needs 'unsafe-inline'
 * for its own inline bootstrap scripts on the admin (React) pages.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:",
  `img-src 'self' data: blob:${supabaseHost ? ` https://${supabaseHost}` : ''}`,
  `media-src 'self'${supabaseHost ? ` https://${supabaseHost}` : ''}`,
  `connect-src 'self'${supabaseHost ? ` https://${supabaseHost}` : ''}`,
  'frame-src https://maps.google.com https://www.google.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const legacyRedirects: [string, string][] = [
  ['/index.html', '/'],
  ['/about.html', '/about'],
  ['/services.html', '/services'],
  ['/package.html', '/packages'],
  ['/destinations.html', '/destinations'],
  ['/vehicle.html', '/vehicles'],
  ['/contact.html', '/contact'],
  ['/book.html', '/booking'],
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Admin image uploads go through a server action; the bucket limit is 5 MB (+ form overhead).
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  // Responsive hero image (src/lib/images.ts): /_next/image resizes and serves AVIF or WebP
  // (whichever the browser accepts). Remote images are allowed from this project's public
  // "media" bucket only.
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: supabaseHost
      ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/storage/v1/object/public/media/**' }]
      : [],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      {
        source: '/(assets|css|js)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
  async redirects() {
    // Old .html URLs (linked from Google and bookmarks) → clean routes. Query strings are kept.
    return legacyRedirects.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default nextConfig;
