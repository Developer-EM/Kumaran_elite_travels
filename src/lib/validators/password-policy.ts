/**
 * Rules for a password chosen on the Account and reset pages. Shared by the browser (strength
 * meter) and the server (which decides).
 */
export const MIN_PASSWORD = 12;
/** Supabase Auth stores passwords with bcrypt, which reads 72 bytes at most. */
const MAX_PASSWORD_BYTES = 72;

/** Common passwords of 12 or more characters (shorter ones are refused by length already). */
const COMMON = new Set(
  `123456789012 1234567890123 12345678901234 123456789123 1234567891011 012345678910 111111111111 000000000000 123123123123 121212121212
  112233445566 987654321098 098765432109 password1234 password12345 password123456 passwordpassword password@123 password@1234 p@ssw0rd1234 p@ssword1234
  passw0rd1234 mypassword123 newpassword123 changeme1234 changemenow123 qwertyuiop12 qwertyuiop123 qwerty123456 qwerty1234567 qwertyqwerty
  1q2w3e4r5t6y 1qaz2wsx3edc qazwsxedcrfv asdfghjkl123 zxcvbnm12345 abc123456789 abcd12345678 abcdefghijkl abcdefgh1234 a1b2c3d4e5f6 iloveyou1234 iloveyou12345
  welcome12345 welcome@1234 letmein12345 administrator admin1234567 admin12345678 admin@123456 adminadmin12 adminadminadmin superman1234 football1234 baseball1234 sunshine1234
  princess1234 dragon123456 monkey123456 india1234567 india@123456 krishna12345 kumaran12345 kumaran@1234 kumaran@12345 kumarantravels kumarantravels123
  kumarantours kumaranelite kumaranelitetravels kumaranelite123`.split(/\s+/),
);

/** Why the password is not accepted, or null. */
export function passwordProblem(password: string, context: { email?: string; current?: string } = {}): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return 'This password is too long (72 characters at most).';
  const lower = password.toLowerCase();
  if (context.email && lower === context.email.toLowerCase()) return 'The password must not be your email address.';
  if (context.current && password === context.current) return 'The new password must be different from the current one.';
  if (COMMON.has(lower) || /^(.{1,3})\1+$/.test(lower)) return 'This password is too common. Choose another one.';
  return null;
}

/** 0 = not accepted, 1 = fair, 2 = good, 3 = strong. */
export function passwordStrength(password: string, email?: string): 0 | 1 | 2 | 3 {
  if (passwordProblem(password, { email })) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  const score = (password.length >= 20 ? 2 : password.length >= 16 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (new Set(password).size >= 10 ? 1 : 0);
  return score >= 3 ? 3 : score === 2 ? 2 : 1;
}
