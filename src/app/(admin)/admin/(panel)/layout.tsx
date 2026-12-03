import { requireAdmin } from '@/lib/admin/auth';
import { logout } from '@/lib/admin/actions';
import { AdminNav } from '@/components/admin/AdminNav';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <div className="adm-brand">
          Kumaran Elite Travels<span>Website admin</span>
        </div>
        <AdminNav />
        <div className="adm-side-foot">
          Signed in as {admin.email}
          <form action={logout}>
            <button type="submit" className="adm-link-btn">
              Sign out
            </button>
          </form>
          <p>
            <a href="/" target="_blank" rel="noopener" style={{ color: '#e9e7e1' }}>
              View website ↗
            </a>
          </p>
        </div>
      </aside>
      <main className="adm-main" id="main">
        {children}
      </main>
    </div>
  );
}
