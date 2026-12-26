import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EventRow } from '@/components/domain';
import { MonthCalendar } from '@/components/MonthCalendar';
import { Button, Card, Divider, Empty, ErrorView, Loading, Screen, Segmented, SectionHeader } from '@/components/ui';
import { useEvents, useMe, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { clubDateKey, formatFullDate, localeFor } from '@/lib/dates';
import { canCoach } from '@/lib/roles';
import { dayMarks, hasTeam, monthRange } from '@/lib/schedule';

/** 行程分頁：上方月曆、下方這個月（或選到的那天）的活動。 */
export default function ScheduleScreen() {
  const { t, lang } = useLang();
  const me = useMe();
  const teams = useTeams();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState<string | null>(null);
  const events = useEvents({ kind: scope }, monthRange(month.getFullYear(), month.getMonth()));

  const list = events.data ?? [];
  const shown = selected ? list.filter((e) => clubDateKey(new Date(e.startsAt)) === selected) : list;
  const coach = canCoach(me.data?.role);

  return (
    <Screen onRefresh={() => events.refetch()}>
      {coach ? <Button label={t('editor.newEvent')} icon="add" onPress={() => router.push('/event/edit')} /> : null}
      {coach || !me.data || !hasTeam(me.data) ? null : (
        <Segmented
          options={[
            { key: 'mine', label: t('schedule.myTeams') },
            { key: 'all', label: t('schedule.allTeams') },
          ]}
          value={scope}
          onChange={setScope}
        />
      )}
      <MonthCalendar
        month={month}
        onMonth={(d) => { setMonth(d); setSelected(null); }}
        selected={selected}
        onSelect={setSelected}
        marked={dayMarks(list)}
        locale={localeFor(lang)}
      />
      {events.isLoading ? (
        <Loading />
      ) : events.error ? (
        <ErrorView error={events.error} onRetry={events.refetch} />
      ) : (
        <Card>
          <SectionHeader title={selected ? formatFullDate(`${selected}T04:00:00Z`, lang) : month.toLocaleDateString(localeFor(lang), { year: 'numeric', month: 'long' })} />
          {shown.length ? (
            shown.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <EventRow event={e} teams={teams.data} />
              </View>
            ))
          ) : (
            <Empty text={t('schedule.empty')} />
          )}
        </Card>
      )}
    </Screen>
  );
}
