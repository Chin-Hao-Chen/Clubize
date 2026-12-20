import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, ErrorText, Field, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';
import { supabase } from '@/lib/supabase';
import { loadGuestTeams, loadTeams } from '@/lib/teams';
import { useLoad } from '@/lib/use-load';

const NEW = '__new__';

// 建立友誼賽：我方球隊、對手（俱樂部內其他隊、以前的外部對手，或新的外部對手）、主客
export default function NewGameScreen() {
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const [ours, setOurs] = useState<string | null>(null);
  const [opp, setOpp] = useState<string | null>(null);
  const [oppName, setOppName] = useState('');
  const [weAre, setWeAre] = useState<'home' | 'away'>('home');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useLoad(async () => {
    const [teams, guests] = await Promise.all([loadTeams(clubId), loadGuestTeams(clubId)]);
    return { teams, guests };
  }, [clubId]);

  const our = ours ?? data?.teams[0]?.id ?? null;
  const opponents = [
    ...(data?.teams ?? []).filter((x) => x.id !== our).map((x) => ({ value: x.id, label: x.name })),
    ...(data?.guests ?? []).map((x) => ({ value: x.id, label: x.name })),
    { value: NEW, label: t('games.newOpponent') },
  ];
  const oppId = opp ?? (data ? (opponents.length > 1 ? opponents[0].value : NEW) : null);
  const ready = !!our && !!oppId && (oppId !== NEW || !!oppName.trim());

  async function create() {
    if (!our || !oppId) return;
    setBusy(true);
    setError(null);
    try {
      let other = oppId;
      if (oppId === NEW) {
        // 外部對手：建一個由我們代管的訪客俱樂部和它的球隊（之後對方可以認領）
        const { data: guestClub, error: e1 } = await supabase.rpc('create_guest_club', { p_name: oppName.trim(), p_for_club: clubId });
        if (e1) throw e1;
        const { data: team, error: e2 } = await supabase.rpc('create_team', { p_club_id: guestClub, p_name: oppName.trim(), p_short_name: null, p_color: null });
        if (e2) throw e2;
        other = team as string;
      }
      const [home, away] = weAre === 'home' ? [our, other] : [other, our];
      const { data: gameId, error: e3 } = await supabase.rpc('find_or_create_game', {
        p_home: home,
        p_away: away,
        p_starts_at: new Date().toISOString(),
        p_kind: 'friendly',
        p_season_id: null,
        p_league_id: null,
      });
      if (e3) throw e3;
      router.replace({ pathname: '/game/[id]', params: { id: gameId as string } });
    } catch (e) {
      setError(e instanceof Error ? e.message : (e as { message?: string }).message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ErrorText message={error} />
      <Section title={t('games.ourTeam')}>
        <Segmented wrap options={(data?.teams ?? []).map((x) => ({ value: x.id, label: x.name }))} value={our} onChange={setOurs} />
      </Section>
      <Section title={t('games.opponent')}>
        <Segmented wrap options={opponents} value={oppId} onChange={setOpp} />
        {oppId === NEW ? (
          <Card>
            <Field label={t('games.opponentName')} value={oppName} onChangeText={setOppName} maxLength={60} autoFocus />
          </Card>
        ) : null}
      </Section>
      <Section title={t('games.weAre')}>
        <Segmented
          options={[
            { value: 'home', label: t('score.home') },
            { value: 'away', label: t('score.away') },
          ]}
          value={weAre}
          onChange={setWeAre}
        />
      </Section>
      <Button icon="baseball" label={t('games.createGame')} onPress={create} busy={busy} disabled={!ready} />
    </Screen>
  );
}
