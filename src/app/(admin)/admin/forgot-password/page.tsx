import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/admin/ResetForms';

export const metadata: Metadata = { title: 'Forgot password' };
export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  return (
    <main className="adm-login">
      <div className="adm-card">
        <h1>Forgot password</h1>
        <p className="adm-muted">Enter your login email and we will send you a link to choose a new password. Open it in this browser.</p>
        {reason === 'link' ? (
          <p className="adm-flash adm-flash--err" role="alert">
            This reset link is not valid any more, or was opened in another browser. Please request a new one.
          </p>
        ) : null}
        <ForgotPasswordForm />
        <p className="adm-muted" style={{ margin: '20px 0 0' }}>
          <Link href="/admin/login">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}
