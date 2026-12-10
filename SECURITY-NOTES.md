# Security notes for the website admin

What to set up once, and what to do when something goes wrong. No passwords or keys belong in this file.

## 1. Settings in the hosting (environment variables)

| Variable | Needed? | What it does |
|---|---|---|
| `SUPABASE_SECRET_KEY` | yes | Server only. Also signs the admin cookies: changing it signs everyone out and makes two-factor recovery codes invalid. |
| `NEXT_PUBLIC_SITE_URL` | yes | The site's address, e.g. `https://kumaranelitetravels.in`. The links in reset and confirmation emails use it. |
| `ADMIN_EMAILS` | recommended | Login emails allowed into the admin, separated by commas. Empty: every account in the `admin_users` table. **Add a new address here before changing the login email.** |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | optional | Cloudflare Turnstile check on the login page after 3 failed attempts. Set both, then build again. |
| `TRUSTED_IP_HEADER` | recommended | The header in which your hosting passes the visitor's real address (Cloudflare: `cf-connecting-ip`). Without it, attackers may be able to fake their address and avoid the per-address limit. The per-account limit always applies. |

## 2. Steps in the Supabase dashboard

Menu names may differ slightly.

1. **SQL editor:** run `supabase/migrations/20261210000000_admin_2fa_indexes.sql`. Do this before switching on two-factor authentication: it makes the database ask for the code too.
2. **Authentication → URL configuration:** set the Site URL to your address and add `https://YOUR-DOMAIN/admin/auth/confirm**` to the redirect URLs. Without this, reset links lead to the home page.
3. **Authentication → Emails → SMTP:** set up your own email sender. Supabase's built-in one is for testing: it sends only a few emails an hour, and only to members of your Supabase team.
4. **Authentication → Sign in / Providers:** switch **off** "Allow new users to sign up". Strangers who sign up cannot open the admin, but they have no reason to have an account.
5. **Email provider settings:** minimum password length 12; switch on leaked-password protection (may need a paid plan); keep "Secure email change" on, so that both the old and the new address confirm a change.
6. **Multi-factor:** keep the authenticator app (TOTP) enabled.
7. **Authentication → Users:** delete accounts you do not need, especially administrators with a demo or test address (`@example.com`): those cannot receive email, so a forgotten password cannot be reset. First make sure another administrator account works.

Optional: a reset link only works in the browser that asked for it. To make it work on any device, change the link in the "Reset password" email template to
`{{ .SiteURL }}/admin/auth/confirm?type=recovery&token_hash={{ .TokenHash }}`

## 3. How signing in works now

- A session ends after 12 hours, or after 60 minutes without use. Save long edits before a break.
- 5 wrong passwords within 15 minutes lock the account for 15 minutes. Each further mistake doubles the wait, up to 4 hours.
- A browser that has signed in before has its own counter, so strangers guessing passwords cannot lock you out of it.
- "Sign out" ends your sessions on all devices.
- **Admin → Account → Security log** shows the last 50 sign-ins, failures and account changes. Entries are removed after 90 days.

## 4. If you cannot get in

| Problem | Way back |
|---|---|
| Forgot the password | "Forgot password?" on the login page |
| Emails do not arrive | On a computer with this project and its `.env.local`: `npm run create-admin -- your@email` sets a new password |
| Lost the phone with the code app | Type a recovery code instead of the 6-digit code. This switches two-factor off; set it up again |
| Lost the recovery codes too | Supabase dashboard → Authentication → Users → your user → remove the MFA factor |
| Locked out after changing the email | Check that the new address is in `ADMIN_EMAILS`, then restart or redeploy |

## 5. Before deploying

`wrangler.jsonc` publishes this whole folder as static files. `.assetsignore` keeps `.env.local`, the source code and the database files out of it. Do not delete that file. If `wrangler deploy` was ever run from a folder that contained `.env.local`, replace the Supabase secret key.

## 6. Checking it

`npm test` runs the rules. `npm run test:e2e:security` tests a running build with throwaway accounts. By hand:

1. Sign in with the right password, then with a wrong one: "Invalid email or password".
2. Five wrong attempts in a private window: the sixth is refused for 15 minutes.
3. Change the password: the old one stops working, and a second device is signed out.
4. Change the login email: the old address works until the links are opened, then only the new one.
5. Request a password reset and check that the email arrives. The automatic test sends no email.
6. Sign out, then open `/admin/vehicles`: the login page appears.
7. Leave the admin for an hour: the next click leads to the login page.
8. From another website, send a form to `/admin`: it is refused (403).
