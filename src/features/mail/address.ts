/**
 * The one address check the panel uses before it asks the function for a
 * thread: the same shape the function enforces, so a typo is caught in the form
 * instead of coming back as a 400 from the server.
 */
export function isUsableEmail(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 320) return false;
  return /^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(trimmed);
}

export function cleanAddress(value: string | null | undefined): string | null {
  if (!isUsableEmail(value)) return null;
  return (value as string).trim().toLowerCase();
}
