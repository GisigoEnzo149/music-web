/** Turns a title into a URL-safe slug: "Skyline Run (VIP)" becomes "skyline-run-vip". */
export function slugify(input: string): string {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
  return slug || 'item'
}

/** Appends -2, -3 ... until `exists` reports the slug is free. */
export async function uniqueSlug(
  desired: string,
  exists: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(desired)
  if (!(await exists(base))) return base
  for (let suffix = 2; suffix < 500; suffix++) {
    const candidate = `${base}-${suffix}`
    if (!(await exists(candidate))) return candidate
  }
  return `${base}-${Date.now().toString(36)}`
}
