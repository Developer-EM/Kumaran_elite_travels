import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultPageHero, fromPageHeroRow, normalizePageHero, type PageHero, type PageHeroKey } from '../page-hero';
import { normalizeAboutBanner } from '../about-banner';
import type { AboutPageContent } from '../../content/types';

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
 */
export async function loadPageHeroForAdmin(db: SupabaseClient, key: PageHeroKey, aboutDoc?: Promise<unknown>): Promise<{ hero: PageHero; tableMissing: boolean }> {
  const { data, error } = await db.from('page_hero').select('*').eq('page_key', key).maybeSingle();
  if (data) return { hero: normalizePageHero(key, fromPageHeroRow(data)), tableMissing: false };
  const doc = key === 'about' && aboutDoc ? await aboutDoc : null;
  const fallback = doc ? { ...normalizeAboutBanner(doc as AboutPageContent), enabled: true } : defaultPageHero(key);
  return { hero: fallback, tableMissing: Boolean(error) };
}
