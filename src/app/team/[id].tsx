import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConfirmButton } from '@/components/confirm-button';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, Grow, ListItem, Row, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';
import { canCoach } from '@/lib/roles';
import { POSITIONS } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';
import { loadRoster, type RosterPlayer } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

const toInt = (v: string) => (v.trim() === '' ? null : Number.parseInt(v, 10));

// 球隊頁：名單；教練可以新增球員、改背號與守位、讓球員離隊
export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const coach = canCoach(current?.role);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const { data, error: loadError, reload } = useLoad(async () => {
    const team = await must<{ id: string; name: string }>(supabase.from('teams').select('id, name').eq('id', id).single());
    return { team, roster: await loadRoster(id) };
  }, [id]);

  async function run(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) {
      setError(e.message);
      return false;
    }
    await reload();
    return true;
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: data?.team.name ?? '' }} />
      <ErrorText message={error ?? loadError} />
      {coach ? (
        <AddPanel label={t('teams.addPlayer')}>
          {(close) => <AddPlayer teamId={id} busy={busy === 'add'} onAdd={(fn) => run('add', fn).then((ok) => ok && close())} />}
        </AddPanel>
      ) : null}
      <Section title={data ? t('teams.players', { n: data.roster.length }) : t('teams.players', { n: 0 })}>
        {data && !data.roster.length ? <EmptyState icon="people-outline" text={t('teams.noPlayers')} /> : null}
        {data?.roster.map((p) => (
          <Card key={p.id}>
            <ListItem
              title={p.number ? `#${p.number} ${p.name}` : p.name}
              subtitle={p.positions.map((x) => t(`score.posLong.${x}`)).join(', ') || undefined}
              onPress={() => setOpen(open === p.id ? null : p.id)}
            />
            {open === p.id ? (
              <>
                <Button
                  icon="stats-chart"
                  label={t('teams.stats')}
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/player/[id]', params: { id: p.id } })}
                />
                {coach ? (
                  <EditEntry
                    player={p}
                    busy={busy}
                    onSave={(jersey, position) =>
                      run('save', () => supabase.rpc('update_roster_entry', { p_team_id: id, p_player_id: p.id, p_jersey: jersey, p_position: position }))
                    }
                    onRemove={() => run('rm', () => supabase.rpc('end_roster_entry', { p_team_id: id, p_player_id: p.id }))}
                  />
                ) : null}
              </>
            ) : null}
          </Card>
        ))}
      </Section>
    </Screen>
  );
}

type Rpc = () => PromiseLike<{ error: { message: string } | null }>;

function AddPlayer({ teamId, busy, onAdd }: { teamId: string; busy: boolean; onAdd: (fn: Rpc) => void }) {
  const { t } = useI18n();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [number, setNumber] = useState('');
  const [position, setPosition] = useState<string | null>(null);
  const [bats, setBats] = useState<'R' | 'L' | 'S'>('R');
  const [throws, setThrows] = useState<'R' | 'L'>('R');

  const add = () =>
    onAdd(async () => {
      const { data, error } = await supabase.rpc('add_player', {
        p_team_id: teamId,
        p_first_name: first,
        p_last_name: last,
        p_birth_year: null,
        p_bats: bats,
        p_throws: throws,
        p_jersey: toInt(number),
      });
      if (error || !position) return { error };
      return supabase.rpc('update_roster_entry', { p_team_id: teamId, p_player_id: data as string, p_jersey: toInt(number), p_position: position });
    });

  return (
    <>
      <Row>
        <Grow>
          <Field label={t('teams.firstName')} value={first} onChangeText={setFirst} />
        </Grow>
        <Grow>
          <Field label={t('teams.lastName')} value={last} onChangeText={setLast} />
        </Grow>
      </Row>
      <Field label={t('teams.number')} value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
      <Segmented wrap options={POSITIONS.map((p) => ({ value: p, label: t(`score.posLong.${p}`) }))} value={position} onChange={setPosition} />
      <Segmented
        options={[
          { value: 'R', label: `${t('teams.bats')} ${t('teams.right')}` },
          { value: 'L', label: `${t('teams.bats')} ${t('teams.left')}` },
          { value: 'S', label: t('teams.both') },
        ]}
        value={bats}
        onChange={setBats}
      />
      <Segmented
        options={[
          { value: 'R', label: `${t('teams.throws')} ${t('teams.right')}` },
          { value: 'L', label: `${t('teams.throws')} ${t('teams.left')}` },
        ]}
        value={throws}
        onChange={setThrows}
      />
      <Button icon="person-add" label={t('teams.addPlayer')} onPress={add} busy={busy} disabled={!first.trim()} />
    </>
  );
}

function EditEntry({
  player,
  busy,
  onSave,
  onRemove,
}: {
  player: RosterPlayer;
  busy: string | null;
  onSave: (jersey: number | null, position: string | null) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const [number, setNumber] = useState(player.number ?? '');
  const [position, setPosition] = useState<string | null>(player.positions[0] ?? null);
  return (
    <>
      <Field label={t('teams.number')} value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
      <Segmented wrap options={POSITIONS.map((p) => ({ value: p, label: t(`score.posLong.${p}`) }))} value={position} onChange={setPosition} />
      <Button label={t('teams.save')} onPress={() => onSave(toInt(number), position)} busy={busy === 'save'} />
      <ConfirmButton label={t('teams.remove')} compact busy={busy === 'rm'} onConfirm={onRemove} />
    </>
  );
}
