import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultPageHero, fromPageHeroRow, normalizePageHero, type PageHero, type PageHeroKey } from '../page-hero';
import { normalizeAboutBanner } from '../about-banner';
import type { AboutPageContent, ContactPageContent } from '../../content/types';
import { mergeHeroText, type PageHeroText } from '../page-hero-text';
import { defaultHeroText } from '../../views/page-hero';

/** Reads a one-row settings table (id = 1). Throws so the admin error page explains the problem. */
export async function loadSingleton(db: SupabaseClient, table: string): Promise<Record<string, unknown>> {
  const { data, error } = await db.from(table).select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(`Could not load ${table}: ${error.message}`);
  return data ?? {};
}

/** Reads a page_content JSON document. */
export async function loadPageDoc(db: SupabaseClient, key: string): Promise<unknown> {
  const { data, error } = await db.from('page_content').select('data').eq('key', key).maybeSingle();
  if (error) throw new Error(`Could not load page content "${key}": ${error.message}`);
  return data?.data ?? null;
}

/**
 * One page's hero for its admin card. Until the page_hero table exists (or before the page has a
 * row), the hero the website shows today: About's banner from page_content, else the default.
 * `text`: the texts the page shows (saved ones over its current text). About and Contact pass their
 * page document, whose hero texts are their current text. `textMissing`: the table predates the
 * hero texts (their migration has not been run yet).
 */
export async function loadPageHeroForAdmin(
  db: SupabaseClient,
  key: PageHeroKey,
  pageDoc?: Promise<unknown>,
): Promise<{ hero: PageHero; text: PageHeroText; tableMissing: boolean; textMissing: boolean }> {
  const [{ data, error }, doc] = await Promise.all([db.from('page_hero').select('*').eq('page_key', key).maybeSingle(), pageDoc ?? null]);
  const docs = key === 'about' ? { about: doc as AboutPageContent | null } : key === 'contact' ? { contactPage: doc as ContactPageContent | null } : {};
  const current = defaultHeroText(key, docs);
  if (data) {
    const hero = normalizePageHero(key, fromPageHeroRow(data));
    return { hero, text: mergeHeroText(current, hero.text), tableMissing: false, textMissing: !('heading' in data) };
  }
  const hero = key === 'about' && doc ? { ...normalizeAboutBanner(doc as AboutPageContent), enabled: true, text: {} } : defaultPageHero(key);
  return { hero, text: current, tableMissing: Boolean(error), textMissing: Boolean(error) };
}
