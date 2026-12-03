/** Canonical site origin, e.g. https://kumaranelitetravels.in (no trailing slash). */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://kumaranelitetravels.in').replace(/\/+$/, '');
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return siteUrl() + (path.startsWith('/') ? path : `/${path}`);
}
