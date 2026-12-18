/**
 * Where a sign-in sends the person afterwards.
 *
 * `?next=` is written by whoever wrote the link, so it is read as a path on this site and
 * nothing else. A single leading slash, no backslash (a browser reads `\` as `/`, so `/\host`
 * is another site), no whitespace or control character that could hide a second slash, and it
 * has to parse as this origin. Anything else is null, and the caller sends the person to the
 * place they would have gone anyway.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/')) return null;
  if (value.startsWith('//')) return null;
  if (value.includes('\\')) return null;
  // A space or a control character can hide a second slash from the checks above.
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f || character.trim() === '') return null;
  }

  const here = 'https://placeholder.invalid';
  try {
    const url = new URL(value, here);
    if (url.origin !== here) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
