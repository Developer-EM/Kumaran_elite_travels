/** Admin password policy. Returns a list of problems (empty = acceptable). */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < 12) problems.push('at least 12 characters');
  if (password.length > 128) problems.push('at most 128 characters');
  if (!/[a-zA-Z]/.test(password)) problems.push('at least one letter');
  if (!/\d/.test(password)) problems.push('at least one digit');
  if (/^(.)\1+$/.test(password)) problems.push('not a single repeated character');
  const lowered = password.toLowerCase();
  if (['password', 'kumaran', 'admin', 'qwerty', '123456'].some((w) => lowered.includes(w))) {
    problems.push('must not contain common words such as "password", "admin" or the company name');
  }
  return problems;
}
