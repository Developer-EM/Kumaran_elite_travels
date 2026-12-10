import { requireAdmin } from '@/lib/admin/auth';
import { logout } from '@/lib/admin/auth-actions';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminIcon } from '@/components/admin/AdminIcon';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <AdminShell
      email={admin.email ?? ''}
      signOut={
        <form action={logout}>
          <button type="submit" className="adm-btn adm-btn--ghost adm-btn--sm">
            <AdminIcon name="logout" size={16} />
            <span>Sign out</span>
          </button>
        </form>
      }
    >
      {children}
    </AdminShell>
  );
}
