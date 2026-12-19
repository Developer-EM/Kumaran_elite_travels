import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import { buildAssets, buildImages, buildImageSizes } from './scripts/build-assets';

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').host;
  } catch {
    return '';
  }
})();

/** Cloudflare Turnstile on the login page: only when its keys are set (SECURITY-NOTES.md). */
const turnstile = process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? ' https://challenges.cloudflare.com' : '';
const supabase = supabaseHost ? ` https://${supabaseHost}` : '';

/**
 * Content-Security-Policy. The public pages run only this site's own script files; Next.js' own
 * pages (the admin and the 404 page) need 'unsafe-inline' for their inline bootstrap scripts.
 * cdnjs: the full icon library, for pages with an icon outside the self-hosted subset.
 * Google Fonts: the admin's font. Google Maps: the Contact page map.
 */
function csp(kind: 'public' | 'app'): string {
  const dev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    "script-src 'self'" + (kind === 'app' || dev ? " 'unsafe-inline'" : '') + (dev ? " 'unsafe-eval'" : '') + (kind === 'app' ? turnstile : ''),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
    "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:",
    `img-src 'self' data: blob:${supabase}`,
    `media-src 'self'${supabase}`,
    `connect-src 'self'${supabase}`,
    'frame-src https://maps.google.com https://www.google.com' + (kind === 'app' ? turnstile : ''),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp('app') },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];
const PUBLIC_PAGES = ['/', '/(about|booking|contact|destinations|gallery|packages|services|vehicles)', '/packages/:slug'];
const IMMUTABLE = 'public, max-age=31536000, immutable';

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
    minimumCacheTTL: 2678400, // 31 days: uploads get a new name each time, so a copy never goes stale
    remotePatterns: supabaseHost
      ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/storage/v1/object/public/media/**' }]
      : [],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      ...PUBLIC_PAGES.map((source) => ({
        source,
        headers: [
          { key: 'Content-Security-Policy', value: csp('public') },
          // Set here as well as by the route: otherwise `next start` sends these pages uncompressed.
          { key: 'Content-Type', value: 'text/html; charset=utf-8' },
          // The server keeps the finished pages itself and renews them on every admin save. A CDN or
          // browser must ask each time, or it would go on showing the old page.
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      })),
      ...['/admin/:path*', '/api/admin/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      })),
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      // File names change with their content (scripts/build-assets.ts, public/css/fonts.css).
      { source: '/(dist|fonts)/:path*', headers: [{ key: 'Cache-Control', value: IMMUTABLE }] },
      // The admin's live preview is a sandboxed frame (origin null): fonts are requested with CORS.
      { source: '/fonts/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] },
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

export default async function config(phase: string): Promise<NextConfig> {
  // `next dev`: local stand-ins for the Cloudflare bindings (image uploads need IMAGES).
  if (phase === PHASE_DEVELOPMENT_SERVER) await initOpenNextCloudflareForDev();
  if (phase !== PHASE_PRODUCTION_BUILD) return nextConfig;
  const root = process.cwd();
  return {
    ...nextConfig,
    env: {
      ASSET_MANIFEST: JSON.stringify(await buildAssets(root)),
      LOCAL_IMAGES: JSON.stringify(await buildImages(root)),
      LOCAL_IMAGE_SIZES: JSON.stringify(await buildImageSizes(root)),
    },
  };
}
