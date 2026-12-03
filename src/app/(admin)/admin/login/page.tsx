import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/admin/auth';
import { LoginForm } from '@/components/admin/LoginForm';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getAdmin()) redirect('/admin');
  return (
    <main className="adm-login">
      <div className="adm-card">
        <h1>Kumaran Elite Travels</h1>
        <p className="adm-muted">Sign in to manage the website.</p>
        <LoginForm />
      </div>
    </main>
  );
}
