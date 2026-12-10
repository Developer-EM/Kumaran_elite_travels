import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { userDb } from '@/lib/supabase/server';
import { verifiedFactor } from '@/lib/admin/auth';
import { RECOVERY_COOKIE, readRecoveryToken } from '@/lib/admin/session-token';
import { ResetPasswordForm } from '@/components/admin/ResetForms';

export const metadata: Metadata = { title: 'New password' };
export const dynamic = 'force-dynamic';

/** Opened by the link in the reset email (/admin/auth/confirm); resetPassword() checks everything again. */
export default async function ResetPasswordPage() {
  const token = await readRecoveryToken((await cookies()).get(RECOVERY_COOKIE)?.value);
  const { data } = token ? await (await userDb()).auth.getUser() : { data: { user: null } };
  if (!token || data.user?.id !== token.u) redirect('/admin/forgot-password?reason=link');
  return (
    <main className="adm-login">
      <div className="adm-card">
        <h1>Choose a new password</h1>
        <p className="adm-muted">For {data.user.email}. All devices will be signed out.</p>
        <ResetPasswordForm email={data.user.email ?? ''} needsCode={Boolean(verifiedFactor(data.user))} />
      </div>
    </main>
  );
}
