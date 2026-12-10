import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/admin/auth';
import { LoginForm } from '@/components/admin/LoginForm';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

const NOTICES: Record<string, string> = {
  expired: 'You were signed out for security. Please sign in again.',
  reset: 'Your password has been changed. Sign in with the new one.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  if (await getAdmin()) redirect('/admin');
  const { reason } = await searchParams;
  const notice = typeof reason === 'string' && Object.hasOwn(NOTICES, reason) ? NOTICES[reason] : null;
  return (
    <main className="adm-login">
      <div className="adm-card">
        <h1>Kumaran Elite Travels</h1>
        <p className="adm-muted">Sign in to manage the website.</p>
        {notice ? (
          <p className="adm-flash adm-flash--ok" role="status">
            {notice}
          </p>
        ) : null}
        <LoginForm />
      </div>
    </main>
  );
}
