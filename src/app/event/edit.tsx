import { router, Stack, useLocalSearchParams } from 'expo-router';
import { RequireRepo } from '@/data/DataProvider';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { eventKindKey } from '@/components/domain';
import { ChoiceChips, MultiChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useClubAction, useDeleteEvent, useEvent, useGuestTeams, useMe, useSaveEvent, useSetEventCancelled, useTeams, useVenues } from '@/data/queries';
import type { ClubEvent, EventInput, EventKind, GameInput } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { clubDateKey, clubParts, clubWallTimeToIso, formatDateInput, parseDateInput, parseTime } from '@/lib/dates';
import { weeklyDateKeys } from '@/lib/repeat';
import { canCoach } from '@/lib/roles';
import { useTheme } from '@/theme/ThemeProvider';

const KINDS: EventKind[] = ['practice', 'game', 'other'];
const NO_VENUE = 'none';
const NEW_VENUE = 'new';
const NEW_OPPONENT = 'new';

/** 新增或修改活動：球隊（可多隊）、種類、標題、日期時間、集合時間地點、球場（可當場新增）、備註；新增練習與活動時可每週重複。 */
function EditEventScreen() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const event = useEvent(id ?? '');
  const guests = useGuestTeams();
  const me = useMe();
  const teams = useTeams();
  const venues = useVenues();
  if ((id && event.isLoading) || me.isLoading || teams.isLoading || venues.isLoading || guests.isLoading) return <Loading />;
  if (id && event.error) return <ErrorView error={event.error} onRetry={event.refetch} />;
  return <EventForm key={id ?? 'new'} existing={id ? event.data : undefined} initialKind={kind === 'game' ? 'game' : undefined} />;
}

function EventForm({ existing, initialKind }: { existing?: ClubEvent; initialKind?: EventKind }) {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const guests = useGuestTeams();
  const me = useMe();
  const teams = useTeams();
  const venues = useVenues();
  const save = useSaveEvent();
  const setCancelled = useSetEventCancelled();
  const remove = useDeleteEvent();

  const start = existing ? clubParts(existing.startsAt) : null;
  const [teamIds, setTeamIds] = useState<string[]>(existing?.teamIds ?? []);
  const [kind, setKind] = useState<EventKind>(existing?.kind ?? initialKind ?? 'practice');
  // 比賽：我方球隊、對手、主客場、正式／友誼；開始記分後只能改時間地點
  const eg = existing?.game ?? null;
  const ourSide: 'home' | 'away' | null = eg ? (existing!.teamIds.includes(eg.homeTeamId) ? 'home' : 'away') : null;
  const [weAre, setWeAre] = useState<'home' | 'away'>(ourSide ?? 'home');
  const [opp, setOpp] = useState<string>(eg ? (ourSide === 'home' ? eg.awayTeamId : eg.homeTeamId) : '');
  const [oppName, setOppName] = useState('');
  const [gameKind, setGameKind] = useState<'official' | 'friendly'>(eg?.kind ?? 'friendly');
  const [competition, setCompetition] = useState(eg?.competition ?? '');
  const locked = !!eg && eg.status !== 'scheduled' && eg.status !== 'cancelled';
  const isGame = kind === 'game';
  const [title, setTitle] = useState(existing?.title ?? '');
  const [date, setDate] = useState(start ? formatDateInput(start.date) : '');
  const [startTime, setStartTime] = useState(start?.time ?? '');
  const [endTime, setEndTime] = useState(existing?.endsAt ? clubParts(existing.endsAt).time : '');
  const [meetTime, setMeetTime] = useState(existing?.meetAt ? clubParts(existing.meetAt).time : '');
  const [meetPoint, setMeetPoint] = useState(existing?.meetPoint ?? '');
  const [venueId, setVenueId] = useState<string>(existing?.venue?.id ?? NO_VENUE);
  const [venueName, setVenueName] = useState('');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [repeat, setRepeat] = useState(false);
  const [until, setUntil] = useState('');
  const [tried, setTried] = useState(false);
  const addVenue = useClubAction((repo, name: string) => repo.createVenue(name));

  const dateKey = parseDateInput(date);
  const startHm = parseTime(startTime);
  const endHm = endTime.trim() ? parseTime(endTime) : null;
  const meetHm = meetTime.trim() ? parseTime(meetTime) : null;
  const canRepeat = !existing && kind !== 'game';
  const untilKey = repeat && canRepeat ? parseDateInput(until) : null;
  const dateKeys = dateKey ? weeklyDateKeys(dateKey, untilKey) : [];

  const errors = {
    title: !title.trim() && !isGame ? t('editor.required') : null,
    team: isGame && teamIds.length !== 1 ? t2('games.pickOneTeam') : null,
    opponent: isGame && (!opp || (opp === NEW_OPPONENT && !oppName.trim())) ? t('editor.required') : null,
    date: !dateKey ? (date ? t('form.badDate') : t('editor.required')) : null,
    start: !startHm ? (startTime ? t('form.badTime') : t('editor.required')) : null,
    end: endTime.trim() && !endHm ? t('form.badTime') : endHm && startHm && endHm <= startHm ? t('editor.endBeforeStart') : null,
    meet: meetTime.trim() && !meetHm ? t('form.badTime') : meetHm && startHm && meetHm > startHm ? t('editor.meetAfterStart') : null,
    until: repeat && canRepeat && !untilKey ? (until ? t('form.badDate') : t('editor.required')) : null,
    venue: venueId === NEW_VENUE && !venueName.trim() ? t('editor.required') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e: string | null) => (tried ? e : null);

  if (!canCoach(me.data?.role)) return <ErrorView error={t('editor.notAllowed')} />;

  const onSave = async () => {
    setTried(true);
    if (!valid || !dateKey || !startHm) return;
    let venue: string | null = venueId === NO_VENUE ? null : venueId;
    if (venueId === NEW_VENUE) {
      try {
        venue = await addVenue.mutateAsync(venueName);
        setVenueId(venue);
      } catch (e) {
        return showError(t('common.error'), e instanceof Error ? e.message : String(e));
      }
    }
    const input: EventInput = {
      teamIds,
      kind,
      title: title.trim(),
      startsAt: clubWallTimeToIso(dateKey, startHm),
      endsAt: endHm ? clubWallTimeToIso(dateKey, endHm) : null,
      meetAt: meetHm ? clubWallTimeToIso(dateKey, meetHm) : null,
      meetPoint: meetPoint.trim() || null,
      venueId: venue,
      notes: notes.trim() || null,
      game: isGame
        ? ({
            opponentId: opp === NEW_OPPONENT ? null : opp,
            opponentName: oppName.trim(),
            weAre,
            gameKind,
            competition: competition.trim() || null,
          } satisfies GameInput)
        : undefined,
    };
    save.mutate(
      { eventId: existing?.id ?? null, input, starts: dateKeys.map((k) => clubWallTimeToIso(k, startHm)) },
      {
        onSuccess: (newId) => {
          if (existing) router.back();
          else router.replace({ pathname: '/event/[id]', params: { id: newId } });
        },
        onError: (e) => showError(t('common.error'), e.message),
      },
    );
  };

  const onCancelEvent = async () => {
    if (!existing) return;
    const cancelling = !existing.cancelled;
    if (cancelling && !(await confirmAction(t('editor.cancelEventTitle'), t('editor.cancelEventBody'), t('editor.cancelEvent'), t('common.back')))) return;
    setCancelled.mutate(
      { eventId: existing.id, cancelled: cancelling },
      { onSuccess: () => router.back(), onError: (e) => showError(t('common.error'), e.message) },
    );
  };

  const onDelete = async () => {
    if (!existing) return;
    if (!(await confirmAction(t('editor.deleteEventTitle'), t('editor.deleteEventBody'), t('editor.delete'), t('common.cancel')))) return;
    remove.mutate(existing.id, {
      onSuccess: () => router.dismissTo('/schedule'),
      onError: (e) => showError(t('common.error'), e.message),
    });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: existing ? t('editor.editEvent') : isGame ? t2('games.createGame') : t('editor.newEvent') }} />
      <Screen>
        <Card>
          <ChoiceChips
            label={t('editor.type')}
            options={(existing?.kind === 'game' ? (['game'] as EventKind[]) : existing ? KINDS.filter((k) => k !== 'game') : KINDS).map((k) => ({ key: k, label: t(eventKindKey(k)) }))}
            value={kind}
            onChange={(k) => {
              setKind(k);
              if (k === 'game' && teamIds.length > 1) setTeamIds(teamIds.slice(0, 1));
            }}
          />
          {isGame ? (
            <ChoiceChips
              label={t2('games.ourTeam')}
              options={(teams.data ?? []).filter((x) => !x.archived).map((x) => ({ key: x.id, label: x.name }))}
              value={teamIds[0] ?? null}
              onChange={(k) => !locked && setTeamIds([k])}
              hint={show(errors.team) ?? undefined}
            />
          ) : (
            <MultiChips
              label={t('editor.team')}
              options={(teams.data ?? []).filter((x) => !x.archived).map((x) => ({ key: x.id, label: x.name }))}
              value={teamIds}
              onChange={setTeamIds}
              hint={t('editor.teamsHint')}
            />
          )}
          <TextField
            label={t('editor.titleField')}
            value={title}
            onChangeText={setTitle}
            placeholder={isGame ? t2('games.titleAuto') : t('editor.eventTitlePlaceholder')}
            error={show(errors.title)}
            maxLength={120}
          />
        </Card>

        {isGame ? (
          <Card>
            {locked ? <T variant="small">{t2('games.lockedStarted')}</T> : null}
            <ChoiceChips
              label={t2('games.opponent')}
              options={[
                ...(guests.data ?? []).map((g) => ({ key: g.id, label: g.name })),
                ...(eg && !(guests.data ?? []).some((g) => g.id === opp) ? [{ key: opp, label: (ourSide === 'home' ? eg.awayName : eg.homeName) ?? t2('games.opponent') }] : []),
                ...(locked ? [] : [{ key: NEW_OPPONENT, label: t2('games.newOpponent') }]),
              ]}
              value={opp || null}
              onChange={(k) => !locked && setOpp(k)}
              hint={show(opp ? null : errors.opponent) ?? undefined}
            />
            {opp === NEW_OPPONENT ? (
              <TextField label={t2('games.opponentName')} value={oppName} onChangeText={setOppName} maxLength={60} error={show(errors.opponent)} />
            ) : null}
            <ChoiceChips
              label={t2('games.weAre')}
              options={[
                { key: 'home', label: t('event.home') },
                { key: 'away', label: t('event.away') },
              ]}
              value={weAre}
              onChange={(k) => !locked && setWeAre(k)}
            />
            <ChoiceChips
              label={t2('games.gameType')}
              options={[
                { key: 'friendly', label: t2('games.friendly') },
                { key: 'official', label: t2('games.official') },
              ]}
              value={gameKind}
              onChange={(k) => !locked && setGameKind(k)}
            />
            {gameKind === 'official' ? (
              <TextField label={t2('games.competition')} value={competition} onChangeText={setCompetition} placeholder={t2('games.competitionHint')} maxLength={60} />
            ) : null}
          </Card>
        ) : null}

        <Card>
          <TextField
            label={t('editor.date')}
            value={date}
            onChangeText={setDate}
            placeholder={formatDateInput(clubDateKey(new Date()))}
            keyboardType="numbers-and-punctuation"
            error={show(errors.date)}
            hint={t('form.dateHint')}
          />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label={t('editor.start')} value={startTime} onChangeText={setStartTime} placeholder="18:00" keyboardType="numbers-and-punctuation" error={show(errors.start)} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label={t('editor.end')} value={endTime} onChangeText={setEndTime} placeholder="20:00" keyboardType="numbers-and-punctuation" error={errors.end} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label={t('editor.meet')} value={meetTime} onChangeText={setMeetTime} placeholder="17:45" keyboardType="numbers-and-punctuation" error={errors.meet} />
            </View>
            <View style={{ flex: 2 }}>
              <TextField label={t('editor.meetPoint')} value={meetPoint} onChangeText={setMeetPoint} maxLength={100} />
            </View>
          </View>
          <T variant="caption">{t('editor.clubTime')}</T>
          {canRepeat ? (
            <>
              <SwitchRow label={t('editor.repeatWeekly')} value={repeat} onChange={setRepeat} />
              {repeat ? (
                <TextField
                  label={t('editor.repeatUntil')}
                  value={until}
                  onChangeText={setUntil}
                  placeholder={formatDateInput(clubDateKey(new Date()))}
                  keyboardType="numbers-and-punctuation"
                  error={show(errors.until)}
                  hint={untilKey && dateKey ? t('editor.repeatCount', { count: dateKeys.length }) : t('form.dateHint')}
                />
              ) : null}
            </>
          ) : null}
        </Card>

        <Card>
          <ChoiceChips
            label={t('editor.venue')}
            options={[
              { key: NO_VENUE, label: t('editor.noVenue') },
              ...(venues.data ?? []).map((v) => ({ key: v.id, label: v.name })),
              { key: NEW_VENUE, label: t('editor.newVenue') },
            ]}
            value={venueId}
            onChange={setVenueId}
          />
          {venueId === NEW_VENUE ? (
            <TextField label={t('editor.newVenueName')} value={venueName} onChangeText={setVenueName} maxLength={80} error={show(errors.venue)} />
          ) : null}
          <TextField label={t('editor.notes')} value={notes} onChangeText={setNotes} placeholder={t('editor.notesHint')} multiline maxLength={1000} />
          <T variant="caption">{existing ? t('editor.notifyChange') : t('editor.notifyNew')}</T>
        </Card>

        <Button label={save.isPending ? t('common.saving') : t('editor.save')} icon="checkmark" onPress={onSave} disabled={save.isPending || addVenue.isPending} />
        {tried && !valid ? <T variant="small" color={colors.danger}>{t('editor.fixErrors')}</T> : null}
        {existing ? (
          <>
            <Button
              label={existing.cancelled ? t('editor.restoreEvent') : t('editor.cancelEvent')}
              icon={existing.cancelled ? 'refresh' : 'close-circle-outline'}
              variant="secondary"
              onPress={onCancelEvent}
              disabled={setCancelled.isPending}
            />
            <Button label={t('editor.delete')} icon="trash-outline" variant="danger" onPress={onDelete} disabled={remove.isPending} />
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function EditEventScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <EditEventScreen />
    </RequireRepo>
  );
}
