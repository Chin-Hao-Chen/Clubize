import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Checkbox, ChoiceChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, T } from '@/components/ui';
import {
  useClub,
  usePermissions,
  usePlayers,
  useStaffCandidates,
  useTeam,
  useTeamAdmin,
  useTeams,
  useTeamStaff,
  type TeamAction,
} from '@/data/queries';
import { TEAM_LEVELS, type SportId, type StaffRole, type Team, type TeamLevel } from '@/data/types';
import { withLocalized } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { currentSeason } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

const ROLES: StaffRole[] = ['head_coach', 'coach', 'team_admin'];

/** Club admins: add or change a team, its coaches, move players, start a new season, archive. */
export default function EditTeamScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useLang();
  const perms = usePermissions();
  const team = useTeam(id ?? '');
  const club = useClub();
  if (perms.loading || club.isLoading || (id && team.isLoading)) return <Loading />;
  if (!perms.isClubAdmin) return <Screen><Card><Empty text={t('teamAdmin.notAllowed')} /></Card></Screen>;
  if (id && team.error) return <ErrorView error={team.error} onRetry={team.refetch} />;
  return <TeamForm key={id ?? 'new'} existing={id ? team.data : undefined} sports={club.data?.sports ?? ['baseball']} />;
}

function useRun() {
  const { t } = useLang();
  const admin = useTeamAdmin();
  const run = (a: TeamAction, onSuccess?: (r: string | void) => void) =>
    admin.mutate(a, { onSuccess, onError: (e) => showError(t('common.error'), e.message) });
  return { run, busy: admin.isPending };
}

function TeamForm({ existing, sports }: { existing?: Team; sports: SportId[] }) {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const { run, busy } = useRun();
  const [name, setName] = useState(existing ? L(existing.name) : '');
  const [abbr, setAbbr] = useState(existing?.abbr ?? '');
  const [sport, setSport] = useState<SportId>(existing?.sport ?? sports[0]);
  const [level, setLevel] = useState<TeamLevel | null>(existing?.level ?? null);
  const [ageGroup, setAgeGroup] = useState(existing?.ageGroup ?? '');
  const [tried, setTried] = useState(false);

  const errors = {
    name: name.trim() ? null : t('editor.required'),
    abbr: abbr.trim() ? null : t('editor.required'),
  };
  const valid = !errors.name && !errors.abbr;

  const save = () => {
    setTried(true);
    if (!valid) return;
    run(
      {
        kind: 'save',
        teamId: existing?.id ?? null,
        input: {
          name: withLocalized(existing?.name, lang, name.trim()),
          abbr: abbr.trim().toUpperCase(),
          sport,
          level,
          ageGroup: ageGroup.trim() || null,
        },
      },
      (newId) => {
        if (existing) router.back();
        else if (typeof newId === 'string') router.replace({ pathname: '/team/edit', params: { id: newId } });
      },
    );
  };

  const archive = async () => {
    if (!existing) return;
    if (existing.archived) return run({ kind: 'archive', teamId: existing.id, archived: false });
    if (await confirmAction(t('teamAdmin.archiveTitle'), t('teamAdmin.archiveBody'), t('teamAdmin.archive'), t('common.cancel'))) {
      run({ kind: 'archive', teamId: existing.id, archived: true }, () => router.back());
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: existing ? t('teamAdmin.editTitle') : t('teamAdmin.newTitle') }} />
      <Screen>
        {existing?.archived ? <Chip label={t('teamAdmin.isArchived')} tone="warn" /> : null}
        <Card>
          <TextField label={t('teamAdmin.name')} value={name} onChangeText={setName} placeholder={t('teamAdmin.namePlaceholder')} maxLength={60} error={tried ? errors.name : null} />
          <TextField label={t('teamAdmin.abbr')} hint={t('teamAdmin.abbrHint')} value={abbr} onChangeText={setAbbr} maxLength={6} error={tried ? errors.abbr : null} />
          {sports.length > 1 ? (
            <ChoiceChips label={t('teamAdmin.sport')} options={sports.map((s) => ({ key: s, label: t(`sports.${s}`) }))} value={sport} onChange={setSport} />
          ) : null}
          <ChoiceChips
            label={t('teamAdmin.level')}
            options={TEAM_LEVELS.map((k) => ({ key: k, label: t(`level.${k}`) }))}
            value={level}
            onChange={(k) => setLevel(k === level ? null : k)}
          />
          <TextField label={t('teamAdmin.ageGroup')} hint={t('teamAdmin.ageGroupHint')} value={ageGroup} onChangeText={setAgeGroup} maxLength={20} />
          {existing?.season ? <T variant="small">{t('teamAdmin.seasonShort', { year: existing.season })}</T> : null}
          <Button label={busy ? t('common.saving') : t('editor.save')} icon="checkmark" onPress={save} disabled={busy} />
          {!existing ? <T variant="caption" color={colors.muted}>{t('teamAdmin.afterCreate')}</T> : null}
        </Card>

        {existing ? (
          <>
            <StaffCard team={existing} />
            <MovePlayersCard team={existing} />
            {!existing.archived ? <NewSeasonCard team={existing} /> : null}
            <Button
              label={existing.archived ? t('teamAdmin.restore') : t('teamAdmin.archive')}
              icon={existing.archived ? 'refresh' : 'archive-outline'}
              variant="secondary"
              onPress={archive}
              disabled={busy}
            />
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function StaffCard({ team }: { team: Team }) {
  const { t } = useLang();
  const { run, busy } = useRun();
  const staff = useTeamStaff(team.id);
  const candidates = useStaffCandidates(true);
  const [person, setPerson] = useState<string | null>(null);
  const [role, setRole] = useState<StaffRole>('coach');
  const taken = new Set((staff.data ?? []).map((s) => s.userId));
  const options = (candidates.data ?? []).filter((c) => !taken.has(c.userId)).map((c) => ({ key: c.userId, label: c.name || t('teamAdmin.noName') }));

  const remove = async (userId: string, name: string) => {
    if (await confirmAction(t('teamAdmin.removeCoachTitle'), t('teamAdmin.removeCoachBody', { name }), t('teamAdmin.remove'), t('common.cancel'))) {
      run({ kind: 'staff', teamId: team.id, userId, role: null });
    }
  };

  return (
    <Card>
      <T variant="heading">{t('teamAdmin.coaches')}</T>
      {staff.isLoading ? null : staff.data?.length ? (
        staff.data.map((s, i) => (
          <View key={s.userId}>
            {i > 0 ? <Divider /> : null}
            <Row
              title={s.name || t('teamAdmin.noName')}
              subtitle={t(`staffRole.${s.role}`)}
              right={<Button label={t('teamAdmin.remove')} variant="secondary" onPress={() => remove(s.userId, s.name)} disabled={busy} />}
            />
          </View>
        ))
      ) : (
        <T variant="small">{t('teamAdmin.noCoaches')}</T>
      )}
      <Divider />
      {options.length ? (
        <>
          <ChoiceChips label={t('teamAdmin.addCoach')} hint={t('teamAdmin.addCoachHint')} options={options} value={person} onChange={setPerson} />
          <ChoiceChips options={ROLES.map((r) => ({ key: r, label: t(`staffRole.${r}`) }))} value={role} onChange={setRole} />
          <Button
            label={t('teamAdmin.addCoachButton')}
            icon="person-add-outline"
            variant="secondary"
            disabled={!person || busy}
            onPress={() => person && run({ kind: 'staff', teamId: team.id, userId: person, role }, () => setPerson(null))}
          />
        </>
      ) : (
        <T variant="caption">{t('teamAdmin.noCandidates')}</T>
      )}
    </Card>
  );
}

function MovePlayersCard({ team }: { team: Team }) {
  const { t, L } = useLang();
  const { run, busy } = useRun();
  const players = usePlayers(team.id);
  const teams = useTeams();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<string | null>(null);
  const targets = (teams.data ?? []).filter((x) => x.id !== team.id && x.sport === team.sport);
  if (!players.data?.length || !targets.length) return null;

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const all = picked.size === players.data.length;

  return (
    <Card>
      <T variant="heading">{t('teamAdmin.movePlayers')}</T>
      <T variant="caption">{t('teamAdmin.movePlayersHint')}</T>
      <Checkbox label={t('teamAdmin.selectAll')} value={all} onChange={() => setPicked(all ? new Set() : new Set(players.data!.map((p) => p.id)))} />
      {players.data.map((p) => (
        <Checkbox key={p.id} label={`${p.firstName} ${p.lastName}`} value={picked.has(p.id)} onChange={() => toggle(p.id)} />
      ))}
      <ChoiceChips label={t('teamAdmin.moveTo')} options={targets.map((x) => ({ key: x.id, label: L(x.name) }))} value={target} onChange={setTarget} />
      <Button
        label={t('teamAdmin.moveButton', { count: picked.size })}
        icon="swap-horizontal"
        variant="secondary"
        disabled={!picked.size || !target || busy}
        onPress={() => target && run({ kind: 'move', playerIds: [...picked], teamId: target }, () => setPicked(new Set()))}
      />
    </Card>
  );
}

function NewSeasonCard({ team }: { team: Team }) {
  const { t } = useLang();
  const { run, busy } = useRun();
  const [season, setSeason] = useState(String((team.season ?? currentSeason()) + 1));
  const [movePlayers, setMovePlayers] = useState(true);
  const [archiveOld, setArchiveOld] = useState(true);
  const year = Number(season);
  const valid = Number.isInteger(year) && year >= 2000 && year <= 2100;

  const start = async () => {
    if (!valid) return;
    if (!(await confirmAction(t('teamAdmin.seasonTitle'), t('teamAdmin.seasonBody', { year }), t('teamAdmin.seasonButton'), t('common.cancel')))) return;
    run({ kind: 'season', teamId: team.id, season: year, movePlayers, archiveOld }, (newId) => {
      if (typeof newId === 'string') router.replace({ pathname: '/team/edit', params: { id: newId } });
    });
  };

  return (
    <Card>
      <T variant="heading">{t('teamAdmin.newSeason')}</T>
      <T variant="caption">{t('teamAdmin.newSeasonHint')}</T>
      <TextField label={t('teamAdmin.season')} value={season} onChangeText={setSeason} keyboardType="number-pad" maxLength={4} error={valid ? null : t('teamAdmin.badSeason')} />
      <SwitchRow label={t('teamAdmin.keepPlayers')} hint={t('teamAdmin.keepPlayersHint')} value={movePlayers} onChange={setMovePlayers} />
      <SwitchRow label={t('teamAdmin.archiveOld')} value={archiveOld} onChange={setArchiveOld} />
      <Button label={t('teamAdmin.seasonButton')} icon="calendar-outline" variant="secondary" onPress={start} disabled={!valid || busy} />
    </Card>
  );
}
