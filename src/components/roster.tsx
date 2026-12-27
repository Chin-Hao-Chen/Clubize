import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, MultiChips, TextField } from '@/components/form';
import { Button, Card, SectionHeader, T } from '@/components/ui';
import { useClubAction, useClubPlayers, useMembers, useTeams, useTeamStaff } from '@/data/queries';
import type { Bats, Player, RosterEntry, Throws } from '@/data/types';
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

/** 背號、守備位置、打擊、投球：新增、從俱樂部加入、編輯名單都用這一組；saved 是已經存好的資料。 */
function useEntry(saved: Player | null) {
  const [jersey, setJersey] = useState(saved?.jerseyNumber ?? '');
  const [positions, setPositions] = useState<string[]>(parsePositions(saved?.position));
  const [bats, setBats] = useState<Bats | 'none'>(saved?.bats ?? 'none');
  const [throws, setThrows] = useState<Throws | 'none'>(saved?.throws ?? 'none');
  const parsed = parseJersey(jersey);
  return {
    saved, jersey, setJersey, positions, setPositions, bats, setBats, throws, setThrows,
    ok: parsed.ok,
    value: {
      jersey: parsed.ok ? parsed.value : null, position: joinPositions(positions),
      bats: bats === 'none' ? null : bats, throws: throws === 'none' ? null : throws,
    } satisfies RosterEntry,
    reset: () => { setJersey(''); setPositions([]); setBats('none'); setThrows('none'); },
  };
}

/** onTeam 為 false（還沒分隊）時沒有背號與守備位置。 */
function EntryFields({ entry: e, onTeam = true }: { entry: ReturnType<typeof useEntry>; onTeam?: boolean }) {
  const { t } = useLang();
  return (
    <>
      {onTeam ? (
        <>
          <TextField label={t('roster.jersey')} value={e.jersey} onChangeText={e.setJersey} keyboardType="number-pad" maxLength={2} error={e.ok ? null : t('roster.badJersey')} />
          <PositionPicker saved={e.saved?.position ?? null} value={e.positions} onChange={e.setPositions} />
        </>
      ) : null}
      <ChoiceChips<Bats | 'none'>
        label={t('roster.bats')}
        options={[{ key: 'R', label: t('roster.right') }, { key: 'L', label: t('roster.left') }, { key: 'S', label: t('roster.switch') }, { key: 'none', label: t('roster.unset') }]}
        value={e.bats}
        onChange={e.setBats}
      />
      <ChoiceChips<Throws | 'none'>
        label={t('roster.throws')}
        options={[{ key: 'R', label: t('roster.right') }, { key: 'L', label: t('roster.left') }, { key: 'none', label: t('roster.unset') }]}
        value={e.throws}
        onChange={e.setThrows}
      />
    </>
  );
}

/** 加球員到這一隊：點俱樂部裡還沒有球隊的球員會帶入表單，再點一次取消；沒點就是新增球員。 */
export function AddToTeam({ teamId }: { teamId: string }) {
  const { t } = useLang();
  const players = useClubPlayers();
  const [playerId, setPlayerId] = useState<string | null>(null);
  const teamless = rosterChoices((players.data ?? []).filter((p) => !p.teamIds.length));
  const player = teamless.find((p) => p.id === playerId) ?? null;
  return (
    <>
      {teamless.length ? (
        <View style={{ gap: 8 }}>
          <T variant="bodyStrong">{t('join.fromClub')}</T>
          <ChoiceChips
            options={teamless.map((p) => ({ key: p.id, label: `${p.firstName} ${p.lastName}`.trim() }))}
            value={playerId}
            onChange={(id) => setPlayerId(id === playerId ? null : id)}
          />
        </View>
      ) : null}
      <AddPlayerForm key={player?.id ?? 'new'} teamId={teamId} player={player} onDone={() => setPlayerId(null)} />
    </>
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

type AddPlayerProps = { teamId: string | null; player?: null; onDone: () => void } | { teamId: string; player: Player | null; onDone: () => void };

/**
 * 新增球員到這一隊；teamId 為 null 時先不分隊，也就沒有背號與守備位置。
 * 有 player 時是把俱樂部現有的球員加進來：名字不能改，也不會多建一位球員。
 */
export function AddPlayerForm({ teamId, player, onDone }: AddPlayerProps) {
  const { t } = useLang();
  const [first, setFirst] = useState(player?.firstName ?? '');
  const [last, setLast] = useState(player?.lastName ?? '');
  const entry = useEntry(player ?? null);
  const add = useClubAction(async (repo, v: RosterEntry) => {
    if (player) await repo.addExistingPlayer(teamId, player.id, v);
    else await repo.addPlayer(teamId, { firstName: first.trim(), lastName: last.trim(), ...v, ...(teamId ? null : { jersey: null, position: null }) });
  });
  const title = player ? t('join.add') : t('roster.add');
  const ok = !teamId || entry.ok;

  const save = async () => {
    if (!ok) return;
    if (await attempt(() => add.mutateAsync(entry.value), t('common.error'))) {
      setFirst(''); setLast(''); entry.reset();
      onDone();
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <T variant="bodyStrong">{title}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={first} onChangeText={setFirst} maxLength={40} readOnly={!!player} /></View>
        <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={last} onChangeText={setLast} maxLength={40} readOnly={!!player} /></View>
      </View>
      <EntryFields entry={entry} onTeam={!!teamId} />
      <Button label={title} icon="person-add-outline" onPress={save} disabled={!first.trim() || !ok || add.isPending} />
    </View>
  );
}

/** 改一位球員的姓名、背號、守備位置、打擊與投球，或移出名單。 */
export function RosterEntryEditor({ teamId, player, onDone }: { teamId: string; player: Player; onDone: () => void }) {
  const { t } = useLang();
  const [first, setFirst] = useState(player.firstName);
  const [last, setLast] = useState(player.lastName);
  const entry = useEntry(player);
  const update = useClubAction((repo, v: RosterEntry) => repo.updateRosterEntry(teamId, player.id, v, { firstName: first.trim(), lastName: last.trim() }));
  const end = useClubAction((repo, _v: void) => repo.endRosterEntry(teamId, player.id));
  const name = `${player.firstName} ${player.lastName}`.trim();

  const save = async () => {
    if (first.trim() && entry.ok && (await attempt(() => update.mutateAsync(entry.value), t('common.error')))) onDone();
  };
  const remove = async () => {
    const ok = await confirmAction(t('roster.removeTitle', { name }), t('roster.removeBody'), t('roster.remove'), t('common.cancel'));
    if (ok && (await attempt(() => end.mutateAsync(), t('common.error')))) onDone();
  };

  return (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={first} onChangeText={setFirst} maxLength={40} /></View>
        <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={last} onChangeText={setLast} maxLength={40} /></View>
      </View>
      <EntryFields entry={entry} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button label={t('roster.remove')} variant="danger" onPress={remove} disabled={end.isPending} /></View>
        <View style={{ flex: 1 }}><Button label={t('roster.save')} onPress={save} disabled={!first.trim() || !entry.ok || update.isPending} /></View>
      </View>
    </View>
  );
}
