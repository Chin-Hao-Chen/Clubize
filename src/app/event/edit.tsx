import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useClub, useDeleteEvent, useEvent, useEventStatus, usePermissions, useSaveEvent, useTeams } from '@/data/queries';
import type { ClubEvent, EventInput, EventType, Visibility } from '@/data/types';
import { withLocalized } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { clubDateKey, clubParts, clubWallTimeToIso, parseSwissDate, parseTime, toSwissDate } from '@/lib/dates';
import { confirmAction, showError } from '@/lib/confirm';
import { eventTypesFor, sportConfig } from '@/sports';
import { useTheme } from '@/theme/ThemeProvider';

const CLUB = 'club';

/** Add or change a game, practice, camp, grading or club event (the types depend on the sport). Works on phones and in the browser. */
export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const event = useEvent(id ?? '');
  const perms = usePermissions();
  const teams = useTeams();
  const club = useClub();
  if ((id && event.isLoading) || perms.loading || teams.isLoading || club.isLoading) return <Loading />;
  if (id && event.error) return <ErrorView error={event.error} onRetry={event.refetch} />;
  return <EventForm key={id ?? 'new'} existing={id ? event.data : undefined} />;
}

function defaultVisibility(type: EventType, teamId: string | null): Visibility {
  if (type === 'game') return 'public';
  return teamId ? 'team' : 'members';
}

function EventForm({ existing }: { existing?: ClubEvent }) {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const perms = usePermissions();
  const teams = useTeams();
  const save = useSaveEvent();
  const setStatus = useEventStatus();
  const remove = useDeleteEvent();
  const club = useClub();

  const teamOptions = [
    ...(perms.isClubAdmin ? [{ key: CLUB, label: t('event.clubWide') }] : []),
    ...(teams.data ?? []).filter((x) => perms.canEditTeam(x.id)).map((x) => ({ key: x.id, label: L(x.name) })),
  ];

  const start = existing ? clubParts(existing.startsAt) : null;
  const [team, setTeam] = useState<string | null>(existing ? existing.teamId ?? CLUB : perms.staffTeamIds[0] ?? (perms.isClubAdmin ? CLUB : null));
  const [pickedType, setType] = useState<EventType>(existing?.type ?? 'practice');
  const [visibility, setVisibility] = useState<Visibility | null>(existing?.visibility ?? null);
  const [title, setTitle] = useState(existing ? L(existing.title) : '');
  const [opponent, setOpponent] = useState(existing?.opponent ?? '');
  const [isHome, setIsHome] = useState<'home' | 'away' | null>(existing?.isHome == null ? null : existing.isHome ? 'home' : 'away');
  const [date, setDate] = useState(start ? toSwissDate(start.date) : '');
  const [startTime, setStartTime] = useState(start?.time ?? '');
  const [endTime, setEndTime] = useState(existing?.endsAt ? clubParts(existing.endsAt).time : '');
  const [meetTime, setMeetTime] = useState(existing?.meetAt ? clubParts(existing.meetAt).time : '');
  const [meetPoint, setMeetPoint] = useState(existing?.meetPoint ? L(existing.meetPoint) : '');
  const [locationName, setLocationName] = useState(existing?.locationName ?? '');
  const [address, setAddress] = useState(existing?.locationAddress ?? '');
  const [kit, setKit] = useState(existing?.kit ? L(existing.kit) : '');
  const [tried, setTried] = useState(false);

  const teamId = team === CLUB ? null : team;
  const sports = teamId ? [teams.data?.find((x) => x.id === teamId)?.sport ?? 'baseball'] : club.data?.sports ?? ['baseball'];
  const types = eventTypesFor(sports);
  const type: EventType = types.includes(pickedType) ? pickedType : 'practice';
  const hasOpponent = type === 'game' && sports.some((s) => sportConfig(s).hasOpponent);
  const vis = visibility ?? defaultVisibility(type, teamId);
  const dateKey = parseSwissDate(date);
  const startHm = parseTime(startTime);
  const endHm = endTime.trim() ? parseTime(endTime) : null;
  const meetHm = meetTime.trim() ? parseTime(meetTime) : null;
  const autoTitle = hasOpponent && opponent.trim() ? t('editor.vs', { opponent: opponent.trim() }) : '';
  const finalTitle = title.trim() || autoTitle;

  const errors = {
    team: team === null ? t('editor.required') : null,
    title: !finalTitle ? t('editor.required') : null,
    date: !dateKey ? (date ? t('form.badDate') : t('editor.required')) : null,
    start: !startHm ? (startTime ? t('form.badTime') : t('editor.required')) : null,
    end: endTime.trim() && !endHm ? t('form.badTime') : endHm && startHm && endHm <= startHm ? t('editor.endBeforeStart') : null,
    meet: meetTime.trim() && !meetHm ? t('form.badTime') : meetHm && startHm && meetHm > startHm ? t('editor.meetAfterStart') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e: string | null) => (tried ? e : null);

  if (!perms.canCreate || (existing && !perms.canEditTeam(existing.teamId))) {
    return <ErrorView error={t('editor.notAllowed')} />;
  }

  const onSave = () => {
    setTried(true);
    if (!valid || !dateKey || !startHm) return;
    const input: EventInput = {
      teamId,
      type,
      visibility: !teamId && vis === 'team' ? 'members' : vis,
      title: withLocalized(existing?.title, lang, finalTitle),
      startsAt: clubWallTimeToIso(dateKey, startHm),
      endsAt: endHm ? clubWallTimeToIso(dateKey, endHm) : null,
      meetAt: meetHm ? clubWallTimeToIso(dateKey, meetHm) : null,
      meetPoint: meetPoint.trim() ? withLocalized(existing?.meetPoint, lang, meetPoint.trim()) : null,
      locationName: locationName.trim() || null,
      locationAddress: address.trim() || null,
      kit: kit.trim() ? withLocalized(existing?.kit, lang, kit.trim()) : null,
      opponent: hasOpponent ? opponent.trim() || null : null,
      isHome: hasOpponent && isHome ? isHome === 'home' : null,
    };
    save.mutate(
      { id: existing?.id, input },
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
    const cancelling = existing.status !== 'cancelled';
    if (cancelling && !(await confirmAction(t('editor.cancelEventTitle'), t('editor.cancelEventBody'), t('editor.cancelEvent'), t('common.back')))) return;
    setStatus.mutate(
      { id: existing.id, status: cancelling ? 'cancelled' : 'scheduled' },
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
      <Stack.Screen options={{ title: existing ? t('editor.editEvent') : t('editor.newEvent') }} />
      <Screen>
        <Card>
          <ChoiceChips label={t('editor.team')} options={teamOptions} value={team} onChange={setTeam} />
          {show(errors.team) ? <T variant="caption" color={colors.danger}>{errors.team}</T> : null}
          <ChoiceChips label={t('editor.type')} options={types.map((k) => ({ key: k, label: t(`eventType.${k}`) }))} value={type} onChange={setType} />
          {hasOpponent ? (
            <>
              <TextField label={t('editor.opponent')} value={opponent} onChangeText={setOpponent} autoCapitalize="words" maxLength={80} />
              <ChoiceChips
                options={[
                  { key: 'home', label: t('event.home') },
                  { key: 'away', label: t('event.away') },
                ]}
                value={isHome}
                onChange={setIsHome}
              />
            </>
          ) : null}
          <TextField
            label={t('editor.titleField')}
            value={title}
            onChangeText={setTitle}
            placeholder={autoTitle || t('editor.eventTitlePlaceholder')}
            error={show(errors.title)}
            maxLength={120}
          />
        </Card>

        <Card>
          <TextField
            label={t('editor.date')}
            value={date}
            onChangeText={setDate}
            placeholder={toSwissDate(clubDateKey(new Date()))}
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
              <TextField label={t('editor.meetPoint')} value={meetPoint} onChangeText={setMeetPoint} maxLength={120} />
            </View>
          </View>
          <T variant="caption">{t('editor.clubTime')}</T>
        </Card>

        <Card>
          <TextField label={t('editor.locationName')} value={locationName} onChangeText={setLocationName} maxLength={120} />
          <TextField label={t('editor.address')} value={address} onChangeText={setAddress} placeholder={t('editor.addressPlaceholder')} maxLength={200} />
          <TextField label={t('event.kit')} value={kit} onChangeText={setKit} maxLength={200} />
        </Card>

        <Card>
          <ChoiceChips<Visibility>
            label={t('editor.visibility')}
            options={(['public', 'members', ...(teamId ? ['team' as const] : [])] as Visibility[]).map((k) => ({ key: k, label: t(`visibility.${k}`) }))}
            value={!teamId && vis === 'team' ? 'members' : vis}
            onChange={setVisibility}
            hint={t(`visibility.${!teamId && vis === 'team' ? 'members' : vis}Hint`)}
          />
          <T variant="caption">{existing ? t('editor.notifyChange') : t('editor.notifyNew')}</T>
        </Card>

        <Button label={save.isPending ? t('common.saving') : t('editor.save')} icon="checkmark" onPress={onSave} disabled={save.isPending} />
        {tried && !valid ? <T variant="small" color={colors.danger}>{t('editor.fixErrors')}</T> : null}
        {existing ? (
          <>
            {/* A played game keeps its result: it can only be deleted, not cancelled. */}
            {existing.status === 'final' ? null : <Button
              label={existing.status === 'cancelled' ? t('editor.restoreEvent') : t('editor.cancelEvent')}
              icon={existing.status === 'cancelled' ? 'refresh' : 'close-circle-outline'}
              variant="secondary"
              onPress={onCancelEvent}
              disabled={setStatus.isPending}
            />}
            <Button label={t('editor.delete')} icon="trash-outline" variant="danger" onPress={onDelete} disabled={remove.isPending} />
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
