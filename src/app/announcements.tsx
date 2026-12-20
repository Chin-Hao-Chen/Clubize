import { router, Stack } from 'expo-router';
import { useEffect } from 'react';

import { AnnouncementCard } from '@/components/announcement-card';
import { Button, EmptyState, ErrorText, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { signImages } from '@/lib/announcement-image';
import { loadAnnouncements, loadSeenAt } from '@/lib/announcements';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { rpc } from '@/lib/events';
import { canCoach } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

// 全部公告。打開這頁就算看過（首頁的未讀數歸零）。
export default function AnnouncementsScreen() {
  const { t } = useI18n();
  const { session } = useAuth();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const coach = canCoach(current?.role);
  const userId = session?.user.id ?? '';

  const { data, error } = useLoad(async () => {
    const [list, seenAt] = await Promise.all([loadAnnouncements(clubId), loadSeenAt(clubId, userId)]);
    const images = await signImages(list.map((a) => a.image_path)).catch(() => ({}) as Record<string, string>);
    return { list, seenAt, images };
  }, [clubId, userId]);

  useEffect(() => {
    if (data && clubId) rpc('mark_announcements_seen', { p_club_id: clubId }).catch(() => {});
  }, [data, clubId]);

  return (
    <Screen>
      <Stack.Screen options={{ title: t('announce.title') }} />
      <ErrorText message={error} />
      {coach ? <Button icon="add" label={t('announce.new')} onPress={() => router.push('/announcement/edit')} /> : null}
      {data && !data.list.length ? <EmptyState icon="megaphone-outline" text={t('announce.none')} /> : null}
      {data?.list.map((a) => (
        <AnnouncementCard key={a.id} a={a} seenAt={data.seenAt} userId={userId} coach={coach} imageUrl={a.image_path ? data.images[a.image_path] : undefined} />
      ))}
    </Screen>
  );
}
