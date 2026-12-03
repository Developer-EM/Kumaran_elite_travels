import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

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
