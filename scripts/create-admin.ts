/**
 * Creates (or promotes) a CMS administrator.
 *
 *   npm run create-admin -- owner@example.com
 *
 * Prompts for the password (never pass it on the command line — it would end up in shell
 * history). Requires at least 12 characters with letters and digits. The user is created in
 * Supabase Auth with a confirmed email and added to public.admin_users.
 */
import { config } from 'dotenv';
import { createInterface } from 'node:readline';
import { createClient } from '@supabase/supabase-js';
import { passwordProblems } from '../src/lib/validators/password';

config({ path: '.env.local' });

function ask(question: string, hidden = false): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    // Mask typed characters.
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => out.output.write(s.includes(question) ? s : '*');
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    }),
  );
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local');

  const email = (process.argv[2] ?? (await ask('Admin email: '))).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email');

  const password = process.env.ADMIN_PASSWORD ?? (await ask('Password (min 12 chars): ', true));
  const problems = passwordProblems(password);
  if (problems.length) throw new Error(`Weak password: ${problems.join('; ')}`);

  const db = createClient(url, key, { auth: { persistSession: false } });

  // Find an existing user with this email, else create one.
  let userId: string | undefined;
  for (let page = 1; !userId; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
    if (data.users.length < 200) break;
  }
  if (userId) {
    const { error } = await db.auth.admin.updateUserById(userId, { password });
    if (error) throw error;
    console.log('Existing user found — password updated.');
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
    console.log('User created.');
  }

  const { error } = await db.from('admin_users').upsert({ user_id: userId, email });
  if (error) throw new Error(`admin_users: ${error.message} — did you run the SQL migration?`);
  console.log(`✓ ${email} is a CMS administrator.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
