'use client';
import type { ActionState } from '@/lib/admin/actions';
import { submittedValues, type FormValues } from '@/lib/admin/fields';
import { ANNOUNCEMENT_FIELDS } from '@/lib/admin/schema';
import { EntityForm } from './EntityForm';

/** Announcement bar editor: the schema-driven form, saved through /api/admin/announcement, with a live preview. */
export function AnnouncementForm({ initial }: { initial: FormValues }) {
  async function save(_prev: ActionState, form: FormData): Promise<ActionState> {
    const keep = submittedValues(ANNOUNCEMENT_FIELDS, form);
    try {
      const res = await fetch('/api/admin/announcement', { method: 'PUT', body: form });
      if (res.status === 401) return { ok: false, message: 'Your session has expired. Sign in again in another tab, then save.', values: keep, nonce: Date.now() };
      const body = (await res.json()) as ActionState;
      // Keep what was submitted: after a save it is the stored value (the page is not re-rendered).
      return { ...body, values: body.values ?? keep, nonce: Date.now() };
    } catch {
      return { ok: false, message: 'Could not reach the server. Check your connection and try again.', values: keep, nonce: Date.now() };
    }
  }

  return (
    <EntityForm
      fields={ANNOUNCEMENT_FIELDS}
      initial={initial}
      action={save}
      previewUrl="/api/admin/preview/announcement"
      submitLabel="Save announcement"
      idPrefix="ann"
    />
  );
}
