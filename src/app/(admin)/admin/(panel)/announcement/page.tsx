import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { ANNOUNCEMENT_FIELDS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { saveSingleton } from '@/lib/admin/actions';
import { loadSingleton } from '@/lib/admin/load';
import { EntityForm } from '@/components/admin/EntityForm';

export const metadata: Metadata = { title: 'Announcement bar' };

export default async function AnnouncementEditor() {
  const { db } = await requireAdmin();
  const row = await loadSingleton(db, 'announcement_bar');
  const now = Date.now();
  const live =
    row.is_active === true &&
    String(row.text ?? '').trim() !== '' &&
    (!row.starts_at || Date.parse(String(row.starts_at)) <= now) &&
    (!row.ends_at || Date.parse(String(row.ends_at)) >= now);

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Announcement bar</h1>
          <p className="adm-muted">A one-line message shown above the header on every page, e.g. festival offers or holiday hours.</p>
          <p>
            Currently: <span className={`adm-badge ${live ? 'adm-badge--on' : 'adm-badge--off'}`}>{live ? 'Showing on the website' : 'Not showing'}</span>
          </p>
        </div>
      </div>
      <div className="adm-card">
        <EntityForm fields={ANNOUNCEMENT_FIELDS} initial={toFormValues(ANNOUNCEMENT_FIELDS, row)} action={saveSingleton.bind(null, 'announcement')} />
      </div>
    </>
  );
}
