import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Card, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useAttendanceRate, usePlayer, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { attendanceRate } from '@/lib/calendar';
import { logoInitial } from '@/lib/club-logo-initial';

/** 球員頁：背號、姓名、球隊、守備位置、打擊／投球習慣、今年練習出席率。成績在比賽記分接上後顯示。 */
function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const player = usePlayer(id);
  const teams = useTeams();
  const year = new Date().getFullYear();
  const att = useAttendanceRate(id, year);

  if (player.isLoading) return <Loading />;
  if (player.error) return <ErrorView error={player.error} onRetry={player.refetch} />;
  const p = player.data!;
  const name = `${p.firstName} ${p.lastName}`.trim();

  return (
    <Screen>
      <Stack.Screen options={{ title: name }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Avatar url={null} text={p.jerseyNumber ? `#${p.jerseyNumber}` : logoInitial(p.firstName)} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="title">{name}</T>
            <T variant="small">
              {[(teams.data ?? []).filter((x) => p.teamIds.includes(x.id)).map((x) => x.name).join('、') || null, p.position ? t(`positions.${p.position}`, { defaultValue: p.position }) : null].filter(Boolean).join(' · ')}
            </T>
            {p.bats && p.throws ? (
              <T variant="small">{t('player.batsThrows', { bats: t(`hand.${p.bats}`), throws: t(`hand.${p.throws}`) })}</T>
            ) : null}
          </View>
        </View>
      </Card>

      <Card>
        <T variant="smallStrong">{t('player.attendance')}</T>
        {att.data && att.data.expected > 0 ? (
          <T variant="title">
            {t('player.attendanceValue', { rate: attendanceRate(att.data.expected, att.data.present) ?? 0, present: att.data.present, expected: att.data.expected })}
          </T>
        ) : (
          <T variant="small">{t('player.attendanceNone')}</T>
        )}
      </Card>

      <Card>
        <T variant="smallStrong">{t('player.batting')}</T>
        <Empty text={t('player.noStats')} />
        <T variant="caption">{t('player.statsNote')}</T>
      </Card>

      <T variant="caption">{t('player.privacy')}</T>
    </Screen>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function PlayerScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <PlayerScreen />
    </RequireRepo>
  );
}
