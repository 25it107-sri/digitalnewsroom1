export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'story'
  );
}

export async function uniqueSlug(base: string, exists: (s: string) => Promise<boolean>) {
  const root = slugify(base);
  let candidate = root;
  let n = 1;
  while (await exists(candidate)) candidate = `${root}-${++n}`;
  return candidate;
}
