import type { Metadata } from 'next';
import { requireAdmin, verifiedFactor } from '@/lib/admin/auth';
import { recentSecurityEvents } from '@/lib/admin/security-log';
import { ChangeEmailForm, ChangePasswordForm, TwoFactorForm } from '@/components/admin/AccountForms';

export const metadata: Metadata = { title: 'Account' };

const time = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  const admin = await requireAdmin();
  const [{ email: result }, events] = await Promise.all([searchParams, recentSecurityEvents()]);
  const pending = admin.user.new_email;
  const twoFactor = Boolean(verifiedFactor(admin.user));
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Account</h1>
          <p className="adm-muted">Your login email, password and sign-in security.</p>
        </div>
      </div>
      {result === 'failed' ? (
        <div className="adm-flash adm-flash--err" role="alert">
          The confirmation link is not valid any more. Your login email is still {admin.email}.
        </div>
      ) : result === 'confirmed' ? (
        <div className="adm-flash adm-flash--ok" role="status">
          {pending ? `Link accepted. Now open the link sent to the other address as well; until then your login email is ${admin.email}.` : `Your login email is ${admin.email}.`}
        </div>
      ) : null}
      <div className="adm-card">
        <h2>Change admin ID (login email)</h2>
        <p className="adm-card-help">
          Current login email: <strong>{admin.email}</strong>. The new address works only after you open the link we send to it.
          {pending ? ` Waiting for confirmation: ${pending}.` : ''}
        </p>
        <ChangeEmailForm />
      </div>
      <div className="adm-card">
        <h2>Change password</h2>
        <p className="adm-card-help">You stay signed in here; every other device is signed out.</p>
        <ChangePasswordForm email={admin.email} />
      </div>
      <div className="adm-card">
        <h2>Two-factor authentication</h2>
        <p className="adm-card-help">
          {twoFactor
            ? 'On. Signing in needs your password and a code from your authenticator app.'
            : 'Off. When on, signing in also needs a code from an app on your phone, so a stolen password is not enough.'}
        </p>
        <TwoFactorForm enabled={twoFactor} />
      </div>
      <div className="adm-card">
        <h2>Security log</h2>
        <p className="adm-card-help">The last 50 sign-ins, failed attempts and account changes (Indian time).</p>
        {events.length ? (
          <div className="adm-table-wrap" tabIndex={0} role="region" aria-label="Security log">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">What</th>
                  <th scope="col">Email</th>
                  <th scope="col">IP address</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="adm-nowrap">{time.format(new Date(e.at))}</td>
                    <td>{e.label}</td>
                    <td>{e.email}</td>
                    <td>{e.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="adm-muted">Nothing yet.</p>
        )}
      </div>
    </>
  );
}
