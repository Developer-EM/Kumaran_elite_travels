import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { ANNOUNCEMENT_FIELDS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { loadSingleton } from '@/lib/admin/load';
import { isAnnouncementLive, normalizeAnnouncement } from '@/lib/hero';
import { AnnouncementForm } from '@/components/admin/AnnouncementForm';

export const metadata: Metadata = { title: 'Announcement bar' };

export default async function AnnouncementEditor() {
  const { db } = await requireAdmin();
  const row = await loadSingleton(db, 'announcement_bar');
  const live = isAnnouncementLive(normalizeAnnouncement(row));

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Announcement bar</h1>
          <p className="adm-muted">
            A short message above the header on every page, e.g. festival offers or holiday hours. When it is switched off or outside its dates,
            nothing is shown and the header moves up. Visitors can close it for their visit.
          </p>
          <p>
            Currently: <span className={`adm-badge ${live ? 'adm-badge--on' : 'adm-badge--off'}`}>{live ? 'Showing on the website' : 'Not showing'}</span>
          </p>
        </div>
      </div>
      <div className="adm-card">
        <AnnouncementForm initial={toFormValues(ANNOUNCEMENT_FIELDS, row)} />
      </div>
    </>
  );
}
