import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DateTimeField } from '@/components/date-time-field';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, MultiChips, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { weeklyDates } from '@/lib/calendar';
import { useClubs } from '@/lib/clubs';
import { canCoach } from '@/lib/roles';
import { gameSide, loadEvent, rpc, type EventKind, type EventRow } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { loadGuestTeams, loadTeams, type Team } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

const NEW = '__new__';
const NONE = '__none__';
const LENGTHS = [60, 90, 120, 150, 180, 240];

// 新增或編輯活動（有 id＝編輯）。新增時可以每週重複到某一天，一次建立多筆。
// 類型是「比賽」時同時建立記分用的比賽（對手、主客場、正式或友誼），不能重複。
export default function EditEventScreen() {
  const { id, day, kind } = useLocalSearchParams<{ id?: string; day?: string; kind?: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const { data, error } = useLoad(async () => {
    const [teams, guests, venues, event] = await Promise.all([
      loadTeams(clubId),
      loadGuestTeams(clubId),
      must<{ id: string; name: string }[]>(supabase.from('venues').select('id, name').eq('club_id', clubId).order('name')),
      id ? loadEvent(id) : Promise.resolve(null),
    ]);
    return { teams, guests, venues, event };
  }, [clubId, id]);
  return (
    <>
      <Stack.Screen options={{ title: id ? t('calendar.editEvent') : t('calendar.newEvent') }} />
      {data ? (
        <EventForm clubId={clubId} id={id} day={day} initialKind={kind === 'game' ? 'game' : undefined} {...data} />
      ) : (
        <Screen>
          <ErrorText message={error} />
        </Screen>
      )}
    </>
  );
}

function EventForm({
  clubId,
  id,
  day,
  initialKind,
  teams,
  guests,
  venues,
  event: e,
}: {
  clubId: string;
  id?: string;
  day?: string;
  initialKind?: EventKind;
  teams: Team[];
  guests: Team[];
  venues: { id: string; name: string }[];
  event: EventRow | null;
}) {
  const { t } = useI18n();
  const coach = canCoach(useClubs().current?.role);

  // 編輯：帶入原本的資料；新增：只有一隊時預設選它
  const [kind, setKind] = useState<EventKind>(e?.kind ?? initialKind ?? 'practice');
  const [title, setTitle] = useState(e?.title ?? '');
  const [teamIds, setTeamIds] = useState<string[]>(e ? e.event_teams.map((x) => x.team_id) : teams.length === 1 ? [teams[0].id] : []);
  const [start, setStart] = useState(() => (e ? new Date(e.starts_at) : defaultStart(day)));
  const [minutes, setMinutes] = useState<number | null>(
    e ? (e.ends_at ? Math.round((Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 60000) : null) : 120,
  );
  const [venue, setVenue] = useState<string>(e?.venue?.id ?? NONE);
  const [venueName, setVenueName] = useState('');
  const [notes, setNotes] = useState(e?.notes ?? '');
  const [repeat, setRepeat] = useState<'none' | 'weekly'>('none');
  const [until, setUntil] = useState(() => new Date(start.getTime() + 7 * 864e5 * 8));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 比賽：我方球隊（單選）、對手、主客場、正式或友誼、賽事名稱
  const side = e?.game ? gameSide(e.game, teams.map((x) => x.id)) : null;
  const [ourTeam, setOurTeam] = useState<string | null>(side?.teamId ?? e?.event_teams[0]?.team_id ?? teams[0]?.id ?? null);
  const [opp, setOpp] = useState<string>(side?.opponentId ?? guests[0]?.id ?? NEW);
  const [oppName, setOppName] = useState('');
  const [weAre, setWeAre] = useState<'home' | 'away'>(side?.weAre ?? 'home');
  const [gameKind, setGameKind] = useState<'official' | 'friendly'>(e?.game?.kind ?? 'friendly');
  const [competition, setCompetition] = useState(e?.game?.competition ?? '');
  const isGame = kind === 'game';
  // 已經開始記分的比賽：對手、主客、類型不能再改
  const locked = !!e?.game && e.game.status !== 'scheduled' && e.game.status !== 'cancelled';
  // 編輯時，比賽和其他類型之間不能互換
  const kinds = (['practice', 'game', 'other'] as const).filter((k) => !id || (e?.kind === 'game') === (k === 'game'));
  const opponents = [
    ...guests.map((x) => ({ value: x.id, label: x.name })),
    // 對手可能是別的俱樂部的球隊，不在訪客清單裡
    ...(side && !guests.some((x) => x.id === side.opponentId)
      ? [{ value: side.opponentId, label: (side.weAre === 'home' ? e?.game?.away?.name : e?.game?.home?.name) ?? t('games.opponent') }]
      : []),
    ...(locked ? [] : [{ value: NEW, label: t('games.newOpponent') }]),
  ];


  const dates = repeat === 'weekly' && !id && !isGame ? weeklyDates(start, until) : [start];
  const kindLabel = t(`calendar.kind.${kind}`);
  const ready =
    (isGame ? !!ourTeam && (opp !== NEW || !!oppName.trim()) : teamIds.length > 0) && (venue !== NEW || !!venueName.trim());
  const lengths = minutes !== null && !LENGTHS.includes(minutes) ? [...LENGTHS, minutes].sort((a, b) => a - b) : LENGTHS;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      let venueId: string | null = venue === NONE ? null : venue;
      if (venue === NEW) {
        const v = await must<{ id: string }>(supabase.from('venues').insert({ club_id: clubId, name: venueName.trim() }).select('id').single());
        venueId = v.id;
      }
      const name = title.trim() || kindLabel;
      const endsAt = minutes ? new Date(start.getTime() + minutes * 60000).toISOString() : null;
      if (isGame) {
        let opponentId = opp;
        if (opp === NEW) {
          // 外部對手：建一個由我們代管的訪客俱樂部和它的球隊（之後對方可以認領）
          const guestClub = await rpc('create_guest_club', { p_name: oppName.trim(), p_for_club: clubId });
          opponentId = (await rpc('create_team', { p_club_id: guestClub, p_name: oppName.trim(), p_short_name: null, p_color: null })) as string;
        }
        const eventId = (await rpc('save_game_event', {
          p_event_id: id ?? null,
          p_club_id: clubId,
          p_team_id: ourTeam,
          p_opponent_id: opponentId,
          p_we_are: weAre,
          p_kind: gameKind,
          p_competition: gameKind === 'official' ? competition : null,
          p_title: title.trim(),
          p_starts_at: start.toISOString(),
          p_ends_at: endsAt,
          p_venue_id: venueId,
          p_notes: notes,
        })) as string;
        if (id) router.back();
        else router.replace({ pathname: '/event/[id]', params: { id: eventId } });
        return;
      }
      if (id) {
        await rpc('update_event', {
          p_event_id: id,
          p_kind: kind,
          p_title: name,
          p_team_ids: teamIds,
          p_starts_at: start.toISOString(),
          p_ends_at: endsAt,
          p_venue_id: venueId,
          p_notes: notes,
        });
        router.back();
      } else {
        const ids = (await rpc('create_events', {
          p_club_id: clubId,
          p_kind: kind,
          p_title: name,
          p_team_ids: teamIds,
          p_starts: dates.map((d) => d.toISOString()),
          p_minutes: minutes,
          p_venue_id: venueId,
          p_notes: notes,
        })) as string[];
        router.replace({ pathname: '/event/[id]', params: { id: ids[0] } });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const hours = (m: number) => t('calendar.hours', { n: Number((m / 60).toFixed(1)) });

  return (
    <Screen>
      <ErrorText message={error} />
      <Section title={t('calendar.type')}>
        <Segmented options={kinds.map((k) => ({ value: k, label: t(`calendar.kind.${k}`) }))} value={kind} onChange={setKind} />
      </Section>
      <Card>
        <Field label={t('calendar.title')} value={title} onChangeText={setTitle} placeholder={isGame ? t('calendar.gamePlaceholder') : kindLabel} maxLength={80} />
      </Card>
      {isGame ? (
        <>
          <Section title={t('games.ourTeam')}>
            <Segmented wrap options={teams.map((x) => ({ value: x.id, label: x.name }))} value={ourTeam} onChange={setOurTeam} />
          </Section>
          {locked ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('games.lockedStarted')}
            </ThemedText>
          ) : null}
          <Section title={t('games.opponent')}>
            <Segmented wrap options={opponents} value={opp} onChange={(v) => !locked && setOpp(v)} />
            {opp === NEW ? (
              <Card>
                <Field label={t('games.opponentName')} value={oppName} onChangeText={setOppName} maxLength={60} autoFocus={!id} />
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
              onChange={(v) => !locked && setWeAre(v)}
            />
          </Section>
          <Section title={t('games.gameType')}>
            <Segmented
              options={[
                { value: 'friendly', label: t('games.friendly') },
                { value: 'official', label: t('games.official') },
              ]}
              value={gameKind}
              onChange={(v) => !locked && setGameKind(v)}
            />
            {gameKind === 'official' ? (
              <Card>
                <Field label={t('games.competition')} value={competition} onChangeText={setCompetition} placeholder={t('games.competitionHint')} maxLength={60} />
              </Card>
            ) : null}
          </Section>
        </>
      ) : (
        <Section title={t('calendar.teams')}>
          <MultiChips options={teams.map((x) => ({ value: x.id, label: x.name }))} value={teamIds} onChange={setTeamIds} />
        </Section>
      )}
      <Section title={t('calendar.when')}>
        <Card>
          <DateTimeField label={t('calendar.date')} mode="date" value={start} onChange={setStart} />
          <DateTimeField label={t('calendar.startTime')} mode="time" value={start} onChange={setStart} />
        </Card>
        <Segmented
          wrap
          options={[{ value: '0', label: t('calendar.noEnd') }, ...lengths.map((m) => ({ value: String(m), label: hours(m) }))]}
          value={String(minutes ?? 0)}
          onChange={(v) => setMinutes(v === '0' ? null : Number(v))}
        />
      </Section>
      {!id && !isGame ? (
        <Section title={t('calendar.repeat')}>
          <Segmented
            options={[
              { value: 'none', label: t('calendar.repeatNone') },
              { value: 'weekly', label: t('calendar.repeatWeekly') },
            ]}
            value={repeat}
            onChange={setRepeat}
          />
          {repeat === 'weekly' ? (
            <Card>
              <DateTimeField label={t('calendar.until')} mode="date" value={until} onChange={setUntil} />
              <ThemedText type="small" themeColor="textSecondary">
                {t('calendar.willCreate', { n: dates.length })}
              </ThemedText>
            </Card>
          ) : null}
        </Section>
      ) : null}
      <Section title={t('calendar.venue')}>
        <Segmented
          wrap
          options={[
            { value: NONE, label: t('calendar.noVenue') },
            ...venues.map((v) => ({ value: v.id, label: v.name })),
            // 教練與管理員可以新增球場（客場等）；修改、刪除在選單的球場資訊，只限管理員
            ...(coach ? [{ value: NEW, label: t('calendar.newVenue') }] : []),
          ]}
          value={venue}
          onChange={setVenue}
        />
        {venue === NEW ? (
          <Card>
            <Field label={t('calendar.venueName')} value={venueName} onChangeText={setVenueName} maxLength={80} autoFocus />
          </Card>
        ) : null}
      </Section>
      <Card>
        <Field label={t('calendar.notes')} value={notes} onChangeText={setNotes} maxLength={1000} multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
      </Card>
      {!isGame && !teamIds.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('calendar.pickTeam')}
        </ThemedText>
      ) : null}
      <Button icon="checkmark" label={t('common.save')} onPress={save} busy={busy} disabled={!ready} />
    </Screen>
  );
}

// 預設：選到的那天（或明天）晚上 7 點
function defaultStart(day?: string): Date {
  const m = day?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(Date.now() + 864e5);
  d.setHours(19, 0, 0, 0);
  return d;
}
