/** Lower-cases text and turns anything that is not a-z / 0-9 into single hyphens. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Returns `base`, or `base-2`, `base-3`, ... the first one `isTaken` says is free.
 * Falls back to a random suffix if the name has no usable characters (e.g. only Bangla letters).
 */
export async function uniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = base || `item-${Math.random().toString(36).slice(2, 8)}`;
  let candidate = root;
  for (let n = 2; await isTaken(candidate); n++) {
    candidate = `${root}-${n}`;
  }
  return candidate;
}

/** Escapes LIKE wildcards so user search text such as "50%" or "a_b" is matched literally. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
