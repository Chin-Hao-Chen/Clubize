import { router } from 'expo-router';
import { useState } from 'react';

import { MonthCalendar } from '@/components/month-calendar';
import { EventItem } from '@/components/event-item';
import { Button, EmptyState, ErrorText, Screen, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { dayKey } from '@/lib/calendar';
import { useClubs } from '@/lib/clubs';
import { loadAttendance, loadEvents, loadMyPlayers } from '@/lib/events';
import { canCoach } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

// 行事曆：上方月曆（有活動的日子標點），下方列出選到那天、或接下來的活動
export default function CalendarScreen() {
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const { current } = useClubs();
  const clubId = current?.id ?? null;
  const coach = canCoach(current?.role);
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState<string | null>(null);

  const y = month.getFullYear();
  const m = month.getMonth();
  const { data, error } = useLoad(async () => {
    if (!clubId || !session) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = new Date(Math.min(new Date(y, m, 1).getTime(), today.getTime()));
    const to = new Date(Math.max(new Date(y, m + 1, 1).getTime(), today.getTime() + 60 * 864e5));
    const [events, mine] = await Promise.all([loadEvents(clubId, from.toISOString(), to.toISOString()), loadMyPlayers(session.user.id)]);
    const att = await loadAttendance(events.map((e) => e.id), mine.map((p) => p.id));
    return { events, mine, att, today };
  }, [clubId, session?.user.id, y, m]);

  const marked = new Set((data?.events ?? []).filter((e) => !e.cancelled_at).map((e) => dayKey(new Date(e.starts_at))));
  const thisMonth = y === new Date().getFullYear() && m === new Date().getMonth();
  const list = (data?.events ?? []).filter((e) => {
    const d = new Date(e.starts_at);
    if (selected) return dayKey(d) === selected;
    if (thisMonth) return d >= data!.today;
    return d.getFullYear() === y && d.getMonth() === m;
  });
  const listTitle = selected
    ? new Date(`${selected}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' })
    : thisMonth
      ? t('calendar.upcoming')
      : month.toLocaleDateString(locale, { year: 'numeric', month: 'long' });

  return (
    <Screen title={t('tabs.calendar')} tab>
      <ErrorText message={error} />
      <MonthCalendar
        month={month}
        onMonth={(d) => {
          setMonth(d);
          setSelected(null);
        }}
        selected={selected}
        onSelect={setSelected}
        marked={marked}
        locale={locale}
      />
      {coach ? (
        <Button icon="add" label={t('calendar.newEvent')} onPress={() => router.push({ pathname: '/event/edit', params: selected ? { day: selected } : {} })} />
      ) : null}
      <Section title={listTitle}>
        {data && !list.length ? <EmptyState icon="calendar-outline" text={t('calendar.none')} /> : null}
        {list.map((e) => (
          <EventItem key={e.id} e={e} mine={data!.mine} att={data!.att} locale={locale} />
        ))}
      </Section>
    </Screen>
  );
}
