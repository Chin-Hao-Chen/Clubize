import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, MultiChips, TextField } from '@/components/form';
import { Button, Card, SectionHeader, T } from '@/components/ui';
import { useClubAction, useClubPlayers, useMembers, useTeams, useTeamStaff } from '@/data/queries';
import type { Bats, Player, Throws } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { parseJersey, rosterChoices } from '@/lib/members';
import { joinPositions, limitPositions, MAX_POSITIONS, parsePositions, positionOptions } from '@/lib/positions';
import { canCoach, canManage, type Role } from '@/lib/roles';

/** 選守備位置：先點的是主守位，最多 4 個。 */
function PositionPicker({ saved, value, onChange }: { saved: string | null; value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useLang();
  const name = (p: string) => t(`positions.${p}`, { defaultValue: p });
  return (
    <View style={{ gap: 4 }}>
      <MultiChips
        label={t('roster.position')}
        hint={t('roster.positionsHint', { max: MAX_POSITIONS })}
        options={positionOptions(saved).map((p) => ({ key: p, label: name(p) }))}
        value={value}
        onChange={(next) => onChange(limitPositions(value, next))}
      />
      {value.length > 1 ? <T variant="small">{t('roster.positionsPicked', { list: value.map(name).join(' / ') })}</T> : null}
    </View>
  );
}

async function attempt(f: () => Promise<unknown>, errorTitle: string): Promise<boolean> {
  try {
    await f();
    return true;
  } catch (e) {
    showError(errorTitle, e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** 負責教練：所有人看得到名字；只有管理員可以指定。 */
export function TeamCoaches({ teamId, role }: { teamId: string; role: Role | undefined }) {
  const { t } = useLang();
  const staff = useTeamStaff(teamId);
  // 成員名單（職稱、可指定的人）只有教練職員讀得到。
  const members = useMembers(canCoach(role));
  const canAssign = canManage(role);
  const set = useClubAction((repo, v: { userId: string; on: boolean }) => repo.setTeamStaff(teamId, v.userId, v.on));
  const [editing, setEditing] = useState(false);
  const ids = (staff.data ?? []).map((x) => x.userId);
  const nameOf = (id: string) => staff.data?.find((x) => x.userId === id)?.name || '—';
  const candidates = (members.data ?? []).filter((m) => m.role !== 'member');

  const change = async (next: string[]) => {
    const added = next.filter((x) => !ids.includes(x));
    const removed = ids.filter((x) => !next.includes(x));
    for (const userId of added) if (!(await attempt(() => set.mutateAsync({ userId, on: true }), t('common.error')))) return;
    for (const userId of removed) if (!(await attempt(() => set.mutateAsync({ userId, on: false }), t('common.error')))) return;
  };

  return (
    <Card>
      <SectionHeader
        title={t('members.headCoaches')}
        actionLabel={canAssign ? (editing ? t('common.done') : t('members.pickCoaches')) : undefined}
        onAction={canAssign ? () => setEditing((x) => !x) : undefined}
      />
      {editing ? (
        <>
          <T variant="small">{t('members.pickCoachesHint')}</T>
          <MultiChips options={candidates.map((m) => ({ key: m.userId, label: m.title ? `${m.name}（${m.title}）` : m.name }))} value={ids} onChange={change} />
        </>
      ) : ids.length ? (
        <T>{ids.map((id) => {
          const title = members.data?.find((m) => m.userId === id)?.title;
          return title ? `${nameOf(id)}（${title}）` : nameOf(id);
        }).join('、')}</T>
      ) : (
        <T variant="small">{t('members.noHeadCoach')}</T>
      )}
    </Card>
  );
}

/** 把俱樂部裡還沒有球隊的球員加進這一隊；沒有這樣的球員時不顯示。 */
export function AddExistingPlayer({ teamId }: { teamId: string }) {
  const { t } = useLang();
  const players = useClubPlayers();
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [jersey, setJersey] = useState('');
  const add = useClubAction((repo, v: { playerId: string; jersey: number | null }) => repo.addExistingPlayer(teamId, v.playerId, v.jersey));
  const parsed = parseJersey(jersey);
  const teamless = rosterChoices((players.data ?? []).filter((p) => !p.teamIds.length));
  if (!teamless.length) return null;

  const save = async () => {
    if (!parsed.ok || !playerId) return;
    if (await attempt(() => add.mutateAsync({ playerId, jersey: parsed.value }), t('common.error'))) {
      setPlayerId(null); setJersey('');
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <T variant="bodyStrong">{t('join.fromClub')}</T>
      <ChoiceChips options={teamless.map((p) => ({ key: p.id, label: `${p.firstName} ${p.lastName}`.trim() }))} value={playerId} onChange={setPlayerId} />
      {playerId ? (
        <>
          <TextField label={t('requests.jerseyOptional')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" maxLength={2} error={parsed.ok ? null : t('roster.badJersey')} />
          <Button label={t('join.add')} icon="person-add-outline" onPress={save} disabled={!parsed.ok || add.isPending} />
        </>
      ) : null}
    </View>
  );
}

/** 在「球隊」分頁新增球員：可以選球隊，也可以先不分隊。 */
export function AddClubPlayerForm({ onDone }: { onDone: () => void }) {
  const { t } = useLang();
  const teams = useTeams();
  const [teamId, setTeamId] = useState('none');
  return (
    <View style={{ gap: 8 }}>
      <ChoiceChips options={[{ key: 'none', label: t('join.noTeam') }, ...(teams.data ?? []).map((x) => ({ key: x.id, label: x.name }))]} value={teamId} onChange={setTeamId} />
      <AddPlayerForm teamId={teamId === 'none' ? null : teamId} onDone={onDone} />
    </View>
  );
}

/** 新增球員到這一隊；teamId 為 null 時先不分隊，也就沒有背號與守備位置。 */
export function AddPlayerForm({ teamId, onDone }: { teamId: string | null; onDone: () => void }) {
  const { t } = useLang();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [jersey, setJersey] = useState('');
  const [positions, setPositions] = useState<string[]>([]);
  const [bats, setBats] = useState<Bats | 'none'>('none');
  const [throws, setThrows] = useState<Throws | 'none'>('none');
  const add = useClubAction((repo, v: { jersey: number | null }) =>
    repo.addPlayer(teamId, {
      firstName: first.trim(), lastName: last.trim(), jersey: teamId ? v.jersey : null, position: teamId ? joinPositions(positions) : null,
      bats: bats === 'none' ? null : bats, throws: throws === 'none' ? null : throws,
    }));
  const parsed = parseJersey(jersey);

  const save = async () => {
    if (!parsed.ok) return;
    if (await attempt(() => add.mutateAsync({ jersey: parsed.value }), t('common.error'))) {
      setFirst(''); setLast(''); setJersey(''); setPositions([]); setBats('none'); setThrows('none');
      onDone();
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <T variant="bodyStrong">{t('roster.add')}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={first} onChangeText={setFirst} maxLength={40} /></View>
        <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={last} onChangeText={setLast} maxLength={40} /></View>
      </View>
      {teamId ? (
        <>
          <TextField label={t('roster.jersey')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" maxLength={2} error={parsed.ok ? null : t('roster.badJersey')} />
          <PositionPicker saved={null} value={positions} onChange={setPositions} />
        </>
      ) : null}
      <ChoiceChips<Bats | 'none'>
        label={t('roster.bats')}
        options={[{ key: 'R', label: t('roster.right') }, { key: 'L', label: t('roster.left') }, { key: 'S', label: t('roster.switch') }, { key: 'none', label: t('roster.unset') }]}
        value={bats}
        onChange={setBats}
      />
      <ChoiceChips<Throws | 'none'>
        label={t('roster.throws')}
        options={[{ key: 'R', label: t('roster.right') }, { key: 'L', label: t('roster.left') }, { key: 'none', label: t('roster.unset') }]}
        value={throws}
        onChange={setThrows}
      />
      <Button label={t('roster.add')} icon="person-add-outline" onPress={save} disabled={!first.trim() || !parsed.ok || add.isPending} />
    </View>
  );
}

/** 改一位球員在這隊的背號與位置，或移出名單。 */
export function RosterEntryEditor({ teamId, player, onDone }: { teamId: string; player: Player; onDone: () => void }) {
  const { t } = useLang();
  const [jersey, setJersey] = useState(player.jerseyNumber ?? '');
  const [positions, setPositions] = useState<string[]>(parsePositions(player.position));
  const update = useClubAction((repo, v: { jersey: number | null }) => repo.updateRosterEntry(teamId, player.id, v.jersey, joinPositions(positions)));
  const end = useClubAction((repo, _v: void) => repo.endRosterEntry(teamId, player.id));
  const parsed = parseJersey(jersey);
  const name = `${player.firstName} ${player.lastName}`.trim();

  const save = async () => {
    if (parsed.ok && (await attempt(() => update.mutateAsync({ jersey: parsed.value }), t('common.error')))) onDone();
  };
  const remove = async () => {
    const ok = await confirmAction(t('roster.removeTitle', { name }), t('roster.removeBody'), t('roster.remove'), t('common.cancel'));
    if (ok && (await attempt(() => end.mutateAsync(), t('common.error')))) onDone();
  };

  return (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      <TextField label={t('roster.jersey')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" maxLength={2} error={parsed.ok ? null : t('roster.badJersey')} />
      <PositionPicker saved={player.position} value={positions} onChange={setPositions} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button label={t('roster.remove')} variant="danger" onPress={remove} disabled={end.isPending} /></View>
        <View style={{ flex: 1 }}><Button label={t('roster.save')} onPress={save} disabled={!parsed.ok || update.isPending} /></View>
      </View>
    </View>
  );
}
