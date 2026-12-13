import { useState } from 'react';
import { View } from 'react-native';

import { EventRow } from '@/components/domain';
import { Card, Divider, Empty, ErrorView, Loading, Screen, Segmented, SectionHeader } from '@/components/ui';
import { useEvents, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';

export default function ScheduleScreen() {
  const { t } = useLang();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const events = useEvents({ kind: scope });
  const teams = useTeams();

  const now = new Date().toISOString();
  const upcoming = events.data?.filter((e) => (e.endsAt ?? e.startsAt) >= now) ?? [];
  const past = (events.data?.filter((e) => (e.endsAt ?? e.startsAt) < now) ?? []).reverse();

  return (
    <Screen onRefresh={() => events.refetch()}>
      <Segmented
        options={[
          { key: 'mine', label: t('schedule.myTeams') },
          { key: 'all', label: t('schedule.allTeams') },
        ]}
        value={scope}
        onChange={setScope}
      />
      {events.isLoading ? (
        <Loading />
      ) : events.error ? (
        <ErrorView error={events.error} onRetry={events.refetch} />
      ) : (
        <>
          <Card>
            <SectionHeader title={t('schedule.upcoming')} />
            {upcoming.length ? (
              upcoming.map((e, i) => (
                <View key={e.id}>
                  {i > 0 ? <Divider /> : null}
                  <EventRow event={e} teams={teams.data} />
                </View>
              ))
            ) : (
              <Empty text={t('schedule.empty')} />
            )}
          </Card>
          {past.length ? (
            <Card>
              <SectionHeader title={t('schedule.past')} />
              {past.map((e, i) => (
                <View key={e.id}>
                  {i > 0 ? <Divider /> : null}
                  <EventRow event={e} teams={teams.data} />
                </View>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}
