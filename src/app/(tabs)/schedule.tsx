import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EventRow } from '@/components/domain';
import { Button, Card, Divider, Empty, ErrorView, Loading, Screen, Segmented, SectionHeader } from '@/components/ui';
import { useEvents, usePermissions, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';

export default function ScheduleScreen() {
  const { t } = useLang();
  const perms = usePermissions();
  const [picked, setScope] = useState<'mine' | 'all'>('mine');
  // Fans and guests have no teams of their own: show the whole public schedule.
  const scope = perms.isMember ? picked : 'all';
  const events = useEvents({ kind: scope });
  const teams = useTeams();

  const now = new Date().toISOString();
  const upcoming = events.data?.filter((e) => (e.endsAt ?? e.startsAt) >= now) ?? [];
  const past = (events.data?.filter((e) => (e.endsAt ?? e.startsAt) < now) ?? []).reverse();

  return (
    <Screen onRefresh={() => events.refetch()}>
      {perms.canCreate ? <Button label={t('editor.newEvent')} icon="add" onPress={() => router.push('/event/edit')} /> : null}
      {perms.isMember ? <Segmented
        options={[
          { key: 'mine', label: t('schedule.myTeams') },
          { key: 'all', label: t('schedule.allTeams') },
        ]}
        value={scope}
        onChange={setScope}
      /> : null}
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
