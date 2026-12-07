'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const GROUPS: { title: string; links: [string, string][] }[] = [
  {
    title: 'Overview',
    links: [
      ['/admin', 'Dashboard'],
      ['/admin/enquiries', 'Enquiries'],
    ],
  },
  {
    title: 'Home page',
    links: [
      ['/admin/home', 'Hero & home blocks'],
      ['/admin/announcement', 'Announcement bar'],
      ['/admin/testimonials', 'Customer reviews'],
    ],
  },
  {
    title: 'Content',
    links: [
      ['/admin/vehicles', 'Vehicles'],
      ['/admin/packages', 'Packages'],
      ['/admin/services', 'Services'],
      ['/admin/gallery', 'Gallery'],
      ['/admin/destinations', 'Destinations'],
      ['/admin/about', 'About'],
      ['/admin/contact', 'Contact settings'],
    ],
  },
  { title: 'Files', links: [['/admin/media', 'Images']] },
];

export function AdminNav() {
  const path = usePathname();
  const current = (href: string) => (href === '/admin' ? path === '/admin' : path === href || path.startsWith(`${href}/`));
  return (
    <nav className="adm-nav" aria-label="Admin">
      {GROUPS.map((g) => (
        <div key={g.title} style={{ display: 'contents' }}>
          <span className="adm-nav-group">{g.title}</span>
          {g.links.map(([href, label]) => (
            <Link key={href} href={href} aria-current={current(href) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
