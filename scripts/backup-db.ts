/**
 * Read-only export of the website's database tables to a local JSON file.
 *
 *   npx tsx scripts/backup-db.ts            # writes backups/db-<timestamp>.json
 *
 * Only SELECTs are run. The output holds customer enquiries (personal data): backups/ is
 * git-ignored, so keep the file on this machine and never commit or share it.
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
 */
import { config } from 'dotenv';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local' });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local');

const TABLES = [
  'contact_info',
  'hero_section',
  'announcement_bar',
  'page_content',
  'page_hero',
  'seo_meta',
  'services',
  'packages',
  'vehicles',
  'places',
  'gallery_items',
  'testimonials',
  'enquiries',
];
const PAGE = 1000;

async function main() {
  const db = createClient(url!, secret!, { auth: { persistSession: false } });
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(t).select('*').range(from, from + PAGE - 1);
      if (error) {
        console.warn(`  ! ${t}: ${error.message}`);
        break;
      }
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    out[t] = rows;
    console.log(`  ${t}: ${rows.length} rows`);
  }
  mkdirSync('backups', { recursive: true });
  const file = `backups/db-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify({ exported_at: new Date().toISOString(), tables: out }, null, 2));
  console.log(`Saved ${file}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
