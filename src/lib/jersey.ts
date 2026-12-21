/**
 * Jersey numbers: whole numbers 0–99, plus "00", which baseball treats as its own number.
 * Stored as text, so "07" and "7" are made the same before saving or comparing.
 */

/** The number as it is saved, or null for "no number". Throws nothing; check with isValidJersey first. */
export function normalizeJersey(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (v === '00') return '00';
  return String(Number(v));
}

/** Empty (no number) is fine; otherwise one or two digits. */
export function isValidJersey(input: string): boolean {
  const v = input.trim();
  return v === '' || /^\d{1,2}$/.test(v);
}

/** Another player on the same team who already wears this number, if any. */
export function jerseyTakenBy<P extends { id: string; jerseyNumber: string | null }>(
  teammates: P[],
  playerId: string,
  input: string,
): P | null {
  const n = isValidJersey(input) ? normalizeJersey(input) : null;
  if (n === null) return null;
  return teammates.find((p) => p.id !== playerId && p.jerseyNumber !== null && isValidJersey(p.jerseyNumber) && normalizeJersey(p.jerseyNumber) === n) ?? null;
}
