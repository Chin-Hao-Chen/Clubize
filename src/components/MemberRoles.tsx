import type { TFunction } from 'i18next';
import { View } from 'react-native';

import { Chip } from '@/components/ui';
import type { ClubPerson, Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';

/** Every role a person holds in the club, as chips. One account can hold several. */
export function RoleChips({ person, teams }: { person: ClubPerson; teams: Team[] | undefined }) {
  const { t } = useLang();
  const abbr = (teamId: string) => teams?.find((x) => x.id === teamId)?.abbr ?? '?';
  const chips: { key: string; label: string; tone: 'purple' | 'blue' | 'orange' | 'ok' | 'neutral' }[] = [];
  if (person.isAdmin) chips.push({ key: 'admin', label: t('me.clubAdmin'), tone: 'purple' });
  for (const s of person.staff) chips.push({ key: `s${s.teamId}`, label: `${t(`staffRole.${s.role}`)} · ${abbr(s.teamId)}`, tone: 'blue' });
  for (const c of person.children) chips.push({ key: `c${c.playerId}`, label: t('members.parentOf', { name: c.firstName }), tone: 'orange' });
  for (const p of person.ownPlayers) chips.push({ key: `p${p.playerId}`, label: `${t('members.player')} · ${abbr(p.teamId)}`, tone: 'ok' });
  if (!chips.length) chips.push({ key: 'member', label: t('members.memberOnly'), tone: 'neutral' });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {chips.map((c) => (
        <Chip key={c.key} label={c.label} tone={c.tone} />
      ))}
    </View>
  );
}

/** Turns a database error about roles into a sentence people understand. */
export function roleErrorText(message: string, t: TFunction): string {
  if (message.includes('last_admin')) return t('members.errLastAdmin');
  if (message.includes('not_in_club')) return t('members.errNotInClub');
  if (message.includes('player_has_account')) return t('members.errPlayerHasAccount');
  const age = /under_min_age:(\d+)/.exec(message);
  if (age) return t('members.errTooYoung', { age: Number(age[1]) });
  return message;
}
