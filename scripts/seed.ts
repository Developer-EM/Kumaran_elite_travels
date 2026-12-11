/**
 * Seeds Supabase with today's site content (src/content/seed-data.ts).
 *
 *   npm run seed            # insert content; refuses to overwrite tables that already have rows
 *   npm run seed -- --force # replace all CMS content with the day-one content
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (server-only) in .env.local.
 * Run the SQL migration in supabase/migrations first.
 */
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { PAGE_HERO_KEYS, PAGE_HERO_PAGES, defaultPageHero, pageHeroRow } from '../src/lib/page-hero';
import { normalizeAboutBanner } from '../src/lib/about-banner';
import {
  aboutPage,
  announcementBar,
  contactInfo,
  contactPage,
  gallery,
  heroSection,
  homeAbout,
  packages,
  places,
  seoMeta,
  services,
  stats,
  testimonials,
  vehicles,
} from '../src/content/seed-data';

config({ path: '.env.local' });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local');
  process.exit(1);
}
const force = process.argv.includes('--force');
const db = createClient(url, key, { auth: { persistSession: false } });

async function check(label: string, p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(`${label}: ${error.message}`);
  console.log(`  ✓ ${label}`);
}

async function replaceCollection(table: string, rows: object[]) {
  const { count, error } = await db.from(table).select('*', { count: 'exact', head: true });
  if (error) throw new Error(`${table}: ${error.message} — did you run the SQL migration?`);
  if ((count ?? 0) > 0 && !force) {
    console.log(`  • ${table}: ${count} rows already present — skipped (use --force to replace)`);
    return;
  }
  if ((count ?? 0) > 0) await check(`${table} cleared`, db.from(table).delete().not('id', 'is', null));
  await check(`${table} (${rows.length})`, db.from(table).insert(rows));
}

async function main() {
  console.log(`Seeding ${url}${force ? ' (force)' : ''}`);
  await check('contact_info', db.from('contact_info').upsert({ id: 1, ...contactInfo }));
  await check('hero_section', db.from('hero_section').upsert({ id: 1, media_type: 'image', ...heroSection }));
  await check('announcement_bar', db.from('announcement_bar').upsert({ id: 1, ...announcementBar }));
  await check(
    'page_content',
    db.from('page_content').upsert([
      { key: 'stats', data: stats },
      { key: 'home_about', data: homeAbout },
      { key: 'about', data: aboutPage },
      { key: 'contact', data: contactPage },
    ]),
  );
  await check('seo_meta', db.from('seo_meta').upsert(seoMeta));
  // Page heroes as the website shows them today (Contact and Gallery: no banner image).
  await check(
    'page_hero',
    db.from('page_hero').upsert(
      PAGE_HERO_KEYS.map((key) => {
        const hero = key === 'about' ? { ...normalizeAboutBanner(aboutPage), enabled: true } : defaultPageHero(key);
        // With each page's current hero text (eyebrow, heading, description, buttons, trust row).
        return pageHeroRow(key, { ...(hero.enabled ? hero : { ...hero, image: '' }), ...PAGE_HERO_PAGES[key].text });
      }),
    ),
  );
  await replaceCollection('services', services);
  await replaceCollection('packages', packages);
  await replaceCollection('vehicles', vehicles);
  await replaceCollection('places', places);
  await replaceCollection('gallery_items', gallery);
  await replaceCollection('testimonials', testimonials);
  console.log('Done.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
