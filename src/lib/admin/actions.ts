'use server';
/**
 * Admin server actions. Every action:
 *   1. calls requireAdmin() (validated session + admin_users membership),
 *   2. validates input on the server (parseForm / explicit checks),
 *   3. writes with the admin's own Supabase session, so RLS enforces admin-only writes again,
 *   4. invalidates the cached public content so the website updates immediately.
 * Next.js rejects server-action POSTs whose Origin does not match the host (CSRF protection).
 */
import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '../content';
import { userDb } from '../supabase/server';
import { requireAdmin } from './auth';
import { isLoginBlocked, recordLoginAttempt } from './throttle';
import { clientIp } from './throttle-rules';
import { applyFields, parseForm, submittedValues, type Field, type FieldErrors, type FormValues } from './fields';
import { CONTACT_INFO_FIELDS, PAGE_DOCS, getCollection, type PageDocKey } from './schema';
import { detectImageType, MAX_UPLOAD_BYTES, isMediaPath, MEDIA_BUCKET } from './media';
import { SERVICE_LINK_ERROR, isValidServiceLink } from '../service-links';

export interface ActionState {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  values?: FormValues;
  /** Changes on every response so the form re-mounts with fresh values. */
  nonce?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function publicContentChanged() {
  revalidateTag(CONTENT_TAG);
}

function invalid(fields: Field[], form: FormData, errors: FieldErrors): ActionState {
  return { ok: false, message: 'Please fix the highlighted fields.', errors, values: submittedValues(fields, form), nonce: Date.now() };
}

function dbFailure(fields: Field[], form: FormData, error: { code?: string; message: string }): ActionState {
  if (error.code === '23505') return invalid(fields, form, { slug: 'This URL slug is already used by another item.' });
  console.error('[admin] database error:', error.message);
  return { ok: false, message: 'The change could not be saved. Please try again.', values: submittedValues(fields, form), nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------------------------
export async function login(_prev: ActionState, form: FormData): Promise<ActionState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase().slice(0, 254);
  const password = String(form.get('password') ?? '');
  const failed: ActionState = { ok: false, message: 'Incorrect email or password.', values: { email }, nonce: Date.now() };
  if (!email || !password || password.length > 128) return failed;

  const ip = clientIp(await headers());
  try {
    if (await isLoginBlocked(ip, email)) {
      return { ok: false, message: 'Too many failed attempts. Please wait 15 minutes and try again.', values: { email }, nonce: Date.now() };
    }
  } catch (err) {
    console.error('[admin] login throttle check failed:', err);
    return { ok: false, message: 'Sign-in is temporarily unavailable.', values: { email }, nonce: Date.now() };
  }

  const db = await userDb();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  let isAdmin = false;
  if (!error && data.user) {
    const { data: row } = await db.from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle();
    isAdmin = Boolean(row);
    if (!isAdmin) await db.auth.signOut();
  }
  await recordLoginAttempt(ip, email, isAdmin).catch((err) => console.error('[admin] could not record login attempt:', err));
  // Same message for a wrong password, an unknown user and a non-admin user.
  if (!isAdmin) return failed;
  redirect('/admin');
}

export async function logout(): Promise<void> {
  const db = await userDb();
  await db.auth.signOut();
  redirect('/admin/login');
}

// ---------------------------------------------------------------------------------------------
// Collections (vehicles, packages, services, gallery, destinations)
// ---------------------------------------------------------------------------------------------
export async function saveCollectionItem(key: string, id: string | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || (id !== null && !UUID.test(id))) return { ok: false, message: 'Unknown item.' };

  const { data, errors } = parseForm(def.fields, form);
  if (Object.keys(errors).length) return invalid(def.fields, form, errors);

  // Services: the Home card link must lead to an existing page or section (empty = /services).
  if (key === 'services' && typeof data.home_link === 'string' && data.home_link.trim()) {
    const [pkgs, svcs] = await Promise.all([
      db.from('packages').select('slug').eq('is_published', true),
      db.from('services').select('id, slug').eq('is_published', true).eq('show_on_services_page', true),
    ]);
    if (pkgs.error || svcs.error) return dbFailure(def.fields, form, (pkgs.error ?? svcs.error)!);
    // This service as submitted (its own slug or visibility may be changing).
    const sectionSlugs = (svcs.data ?? []).filter((s) => s.id !== id).map((s) => String(s.slug));
    if (data.is_published === true && data.show_on_services_page === true && typeof data.slug === 'string') sectionSlugs.push(data.slug);
    if (!isValidServiceLink(data.home_link, { packageSlugs: (pkgs.data ?? []).map((p) => String(p.slug)), serviceSectionSlugs: sectionSlugs })) {
      return invalid(def.fields, form, { home_link: SERVICE_LINK_ERROR });
    }
  }

  if (id) {
    const { data: updated, error } = await db.from(def.table).update(data).eq('id', id).select('id');
    if (error) return dbFailure(def.fields, form, error);
    if (!updated?.length) return { ok: false, message: 'This item no longer exists (or you are not allowed to edit it).' };
    publicContentChanged();
    revalidatePath(`/admin/${key}`, 'layout');
    return { ok: true, message: 'Saved. The website is updated.', nonce: Date.now() };
  }

  const { data: created, error } = await db
    .from(def.table)
    .insert({ ...def.defaults, ...data })
    .select('id')
    .single();
  if (error) return dbFailure(def.fields, form, error);
  publicContentChanged();
  revalidatePath(`/admin/${key}`, 'layout');
  redirect(`/admin/${key}/${created.id}?saved=1`);
}

export async function deleteCollectionItem(key: string, id: string): Promise<void> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || !UUID.test(id)) throw new Error('Unknown item.');
  const { error } = await db.from(def.table).delete().eq('id', id);
  if (error) throw new Error('The item could not be deleted.');
  publicContentChanged();
  revalidatePath(`/admin/${key}`, 'layout');
  redirect(`/admin/${key}?deleted=1`);
}

export async function setPublished(key: string, id: string, value: boolean): Promise<void> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || !UUID.test(id)) throw new Error('Unknown item.');
  const { error } = await db.from(def.table).update({ is_published: value }).eq('id', id);
  if (error) throw new Error('Could not change the published status.');
  publicContentChanged();
  revalidatePath(`/admin/${key}`, 'layout');
}

// ---------------------------------------------------------------------------------------------
// Single-row settings (contact details). The hero is saved through /api/admin/hero.
// ---------------------------------------------------------------------------------------------
const SINGLETONS = {
  contact_info: { table: 'contact_info', fields: CONTACT_INFO_FIELDS, path: '/admin/contact' },
} as const;
export type SingletonKey = keyof typeof SINGLETONS;

export async function saveSingleton(key: SingletonKey, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = SINGLETONS[key];
  if (!def) return { ok: false, message: 'Unknown settings.' };
  const { data, errors } = parseForm(def.fields, form);
  if (Object.keys(errors).length) return invalid(def.fields, form, errors);

  // contact_info.social is a JSON column edited as three fields: keep any other keys in it.
  let row: Record<string, unknown> = data;
  if (key === 'contact_info') {
    const { data: current } = await db.from(def.table).select('social').eq('id', 1).maybeSingle();
    row = { ...data, social: { ...((current?.social as object) ?? {}), ...(data.social as object) } };
  }
  const { error } = await db.from(def.table).upsert({ id: 1, ...row });
  if (error) return dbFailure(def.fields, form, error);
  publicContentChanged();
  revalidatePath(def.path);
  return { ok: true, message: 'Saved. The website is updated.', nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// page_content documents (About page, home "About" block, stats strip, Contact page texts)
// ---------------------------------------------------------------------------------------------
export async function savePageDoc(key: PageDocKey, returnPath: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = PAGE_DOCS[key];
  if (!def) return { ok: false, message: 'Unknown page.' };
  const fields = def.fields as unknown as Field[];
  const { data, errors } = parseForm(fields, form);
  if (Object.keys(errors).length) return invalid(fields, form, errors);

  const { data: current, error: readError } = await db.from('page_content').select('data').eq('key', key).maybeSingle();
  if (readError) return dbFailure(fields, form, readError);
  // Stats are stored as a bare array; the form edits it as "items".
  const next = key === 'stats' ? data.items : applyFields(current?.data, fields, data);
  const { error } = await db.from('page_content').upsert({ key, data: next });
  if (error) return dbFailure(fields, form, error);
  publicContentChanged();
  revalidatePath(returnPath);
  return { ok: true, message: 'Saved. The website is updated.', nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// Images (Supabase Storage bucket "media"; bucket policies also allow admin writes only)
// ---------------------------------------------------------------------------------------------
export interface UploadResult {
  url?: string;
  error?: string;
}

export async function uploadImage(form: FormData): Promise<UploadResult> {
  const { db } = await requireAdmin();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose an image file.' };
  if (file.size > MAX_UPLOAD_BYTES) return { error: 'The image is larger than 5 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { error: 'Only JPEG, PNG, WebP or AVIF images can be uploaded.' };

  const path = `uploads/${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}.${type.ext}`;
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, bytes, { contentType: type.mime, upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[admin] upload failed:', error.message);
    return { error: 'The upload failed. Please try again.' };
  }
  revalidatePath('/admin/media');
  return { url: db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl };
}

const CONTENT_TABLES = ['contact_info', 'hero_section', 'announcement_bar', 'page_content', 'seo_meta', 'services', 'packages', 'vehicles', 'places', 'gallery_items', 'testimonials'];

/** Tables whose content mentions the URL (an image still in use must not be deleted). */
async function findImageUsage(db: Awaited<ReturnType<typeof requireAdmin>>['db'], url: string): Promise<string[]> {
  const results = await Promise.all(CONTENT_TABLES.map((t) => db.from(t).select('*')));
  const used: string[] = [];
  results.forEach((r, i) => {
    if (r.error) throw new Error(`Could not check ${CONTENT_TABLES[i]}: ${r.error.message}`);
    if (JSON.stringify(r.data).includes(url)) used.push(CONTENT_TABLES[i]);
  });
  return used;
}

export async function deleteImage(path: string): Promise<void> {
  const { db } = await requireAdmin();
  if (!isMediaPath(path)) throw new Error('Invalid file.');
  const url = db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  const used = await findImageUsage(db, url);
  if (used.length) redirect(`/admin/media?inuse=${encodeURIComponent(path)}`);
  const { error } = await db.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw new Error('The image could not be deleted.');
  revalidatePath('/admin/media');
  redirect('/admin/media?deleted=1');
}
