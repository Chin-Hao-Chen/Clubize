import type { EventType, SportId } from '@/data/types';

/**
 * What changes from one sport to the next. Everything else (members, schedule, attendance,
 * news, approvals, push, shop) is shared. To add a sport: add it to SPORTS in data/types,
 * describe it here, add its tables in a migration, and give it player sections and
 * `_<sport>` wording overrides in the locale files where the words differ.
 */
export type SportConfig = {
  id: SportId;
  /** Event types offered in the editor, in this order. */
  eventTypes: EventType[];
  /** Teams keep a win–loss record (team sports). */
  hasTeamRecord: boolean;
  /** Games have an opponent and a score. */
  hasOpponent: boolean;
  /** Players wear a number (shown when there is no photo). */
  hasJerseyNumber: boolean;
};

export const SPORT_CONFIG: Record<SportId, SportConfig> = {
  baseball: {
    id: 'baseball',
    eventTypes: ['game', 'practice', 'camp', 'event'],
    hasTeamRecord: true,
    hasOpponent: true,
    hasJerseyNumber: true,
  },
  judo: {
    id: 'judo',
    eventTypes: ['practice', 'grading', 'game', 'camp', 'event'],
    hasTeamRecord: false,
    hasOpponent: false,
    hasJerseyNumber: false,
  },
};

export const sportConfig = (sport: SportId | null | undefined): SportConfig => SPORT_CONFIG[sport ?? 'baseball'] ?? SPORT_CONFIG.baseball;

/** Event types for a team, or for a club-wide event (every type any of the club's sports offers). */
export function eventTypesFor(sports: SportId[]): EventType[] {
  const seen = new Set<EventType>();
  for (const s of sports) for (const type of sportConfig(s).eventTypes) seen.add(type);
  return [...seen];
}

/** Text shown in the round badge when there is no photo: the number, or initials. */
export function avatarText(sport: SportId | null | undefined, p: { jerseyNumber: string | null; firstName: string; lastName: string }, prefix = ''): string {
  if (sportConfig(sport).hasJerseyNumber) return p.jerseyNumber ? `${prefix}${p.jerseyNumber}` : '–';
  return `${p.firstName.charAt(0)}${p.lastName.charAt(0)}`.toUpperCase() || '–';
}
