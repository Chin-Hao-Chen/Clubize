/** Ignores case and accents, so "émile" sits next to "Emma" and "Zoë" after "Yann". */
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

type Named = { firstName: string; lastName: string };

/** Players A–Z by first name, then last name. Every player list in the app uses this order. */
export function byPlayerName(a: Named, b: Named): number {
  return collator.compare(a.firstName.trim(), b.firstName.trim()) || collator.compare(a.lastName.trim(), b.lastName.trim());
}

/** A sorted copy; the list passed in stays as it is. */
export function sortPlayers<P extends Named>(players: readonly P[]): P[] {
  return [...players].sort(byPlayerName);
}
