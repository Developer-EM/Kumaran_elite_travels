/** Comparator for CMS lists ordered by a numeric sort column. */
export function byOrder<K extends string>(key: K) {
  return (a: { [P in K]?: number | null }, b: { [P in K]?: number | null }) => (a[key] ?? 0) - (b[key] ?? 0);
}
