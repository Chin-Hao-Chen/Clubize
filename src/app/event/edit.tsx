import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DateTimeField } from '@/components/date-time-field';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, MultiChips, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { weeklyDates } from '@/lib/calendar';
import { useClubs } from '@/lib/clubs';
import { loadEvent, rpc, type EventKind, type EventRow } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { loadTeams, type Team } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

const NEW = '__new__';
const NONE = '__none__';
const LENGTHS = [60, 90, 120, 150, 180, 240];

// 新增或編輯活動（有 id＝編輯）。新增時可以每週重複到某一天，一次建立多筆。
export default function EditEventScreen() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const { data, error } = useLoad(async () => {
    const [teams, venues, event] = await Promise.all([
      loadTeams(clubId),
      must<{ id: string; name: string }[]>(supabase.from('venues').select('id, name').eq('club_id', clubId).order('name')),
      id ? loadEvent(id) : Promise.resolve(null),
    ]);
    return { teams, venues, event };
  }, [clubId, id]);
  return (
    <>
      <Stack.Screen options={{ title: id ? t('calendar.editEvent') : t('calendar.newEvent') }} />
      {data ? (
        <EventForm clubId={clubId} id={id} day={day} {...data} />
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
  teams,
  venues,
  event: e,
}: {
  clubId: string;
  id?: string;
  day?: string;
  teams: Team[];
  venues: { id: string; name: string }[];
  event: EventRow | null;
}) {
  const { t } = useI18n();

  // 編輯：帶入原本的資料；新增：只有一隊時預設選它
  const [kind, setKind] = useState<EventKind>(e?.kind ?? 'practice');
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


  const dates = repeat === 'weekly' && !id ? weeklyDates(start, until) : [start];
  const kindLabel = t(`calendar.kind.${kind}`);
  const ready = teamIds.length > 0 && (venue !== NEW || !!venueName.trim());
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
      if (id) {
        await rpc('update_event', {
          p_event_id: id,
          p_kind: kind,
          p_title: name,
          p_team_ids: teamIds,
          p_starts_at: start.toISOString(),
          p_ends_at: minutes ? new Date(start.getTime() + minutes * 60000).toISOString() : null,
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
        <Segmented
          options={(['practice', 'game', 'other'] as const).map((k) => ({ value: k, label: t(`calendar.kind.${k}`) }))}
          value={kind}
          onChange={setKind}
        />
      </Section>
      <Card>
        <Field label={t('calendar.title')} value={title} onChangeText={setTitle} placeholder={kind === 'game' ? t('calendar.gamePlaceholder') : kindLabel} maxLength={80} />
      </Card>
      <Section title={t('calendar.teams')}>
        <MultiChips options={teams.map((x) => ({ value: x.id, label: x.name }))} value={teamIds} onChange={setTeamIds} />
      </Section>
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
      {!id ? (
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
            { value: NEW, label: t('calendar.newVenue') },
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
      {!teamIds.length ? (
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
