import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { COLLECTIONS } from '@/lib/admin/schema';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function Dashboard() {
  const { db } = await requireAdmin();
  const counts = await Promise.all(
    COLLECTIONS.map(async (c) => {
      const [all, live] = await Promise.all([
        db.from(c.table).select('id', { count: 'exact', head: true }),
        db.from(c.table).select('id', { count: 'exact', head: true }).eq('is_published', true),
      ]);
      return { c, total: all.count ?? 0, published: live.count ?? 0, error: all.error?.message };
    }),
  );
  const { data: ann } = await db.from('announcement_bar').select('is_active').eq('id', 1).maybeSingle();

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Dashboard</h1>
          <p className="adm-muted">Changes you save appear on the public website straight away.</p>
        </div>
      </div>
      <div className="adm-grid">
        {counts.map(({ c, total, published, error }) => (
          <Link key={c.key} href={`/admin/${c.key}`} className="adm-tile">
            <span className="adm-muted">{c.label}</span>
            <strong>{error ? '—' : total}</strong>
            <span className="adm-muted">{error ? 'Could not load' : `${published} published`}</span>
          </Link>
        ))}
        <Link href="/admin/announcement" className="adm-tile">
          <span className="adm-muted">Announcement bar</span>
          <strong>{ann?.is_active ? 'On' : 'Off'}</strong>
          <span className="adm-muted">Shown above every page when on</span>
        </Link>
      </div>
      <div className="adm-card" style={{ marginTop: 20 }}>
        <h2>Quick links</h2>
        <p>
          <Link href="/admin/home">Edit the home page hero (with live preview)</Link> · <Link href="/admin/contact">Phone, WhatsApp &amp; email</Link> ·{' '}
          <Link href="/admin/media">Uploaded images</Link>
        </p>
      </div>
    </>
  );
}
