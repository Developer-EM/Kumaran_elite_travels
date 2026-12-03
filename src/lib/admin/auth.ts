import 'server-only';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { userDb } from '../supabase/server';

export interface AdminSession {
  db: SupabaseClient;
  userId: string;
  email: string;
}

/**
 * Returns the signed-in administrator, or null.
 * getUser() validates the access token with Supabase Auth (not just the cookie), and the
 * admin_users lookup goes through RLS, which only returns the row when is_admin() is true.
 */
export async function getAdmin(): Promise<AdminSession | null> {
  const db = await userDb();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return null;
  const { data: row } = await db.from('admin_users').select('email').eq('user_id', data.user.id).maybeSingle();
  if (!row) return null;
  return { db, userId: data.user.id, email: row.email as string };
}

/** Guard for every admin page, server action and route handler. Redirects to the login page. */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}
