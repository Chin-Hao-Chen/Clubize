import { router } from 'expo-router';

import { AnnouncementCard } from '@/components/announcement-card';
import { ClubBanner } from '@/components/club-logo';
import { EventItem } from '@/components/event-item';
import { NotificationBell } from '@/components/notification-bell';
import { SideMenuButton } from '@/components/side-menu';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, ListItem, Screen, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { signImages } from '@/lib/announcement-image';
import { isForMe, isUnread, loadAnnouncements, loadSeenAt } from '@/lib/announcements';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { loadAttendance, loadEvents, loadMyPlayers, playersInEvent } from '@/lib/events';
import { canCoach, roleKey } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

const DAY = 864e5;

// 首頁：左上角選單（球場資訊、官方帳號）、右上角通知鈴鐺；還沒回覆的活動（14 天內）、接下來的活動、公告（未讀數、置頂與最新）
export default function HomeScreen() {
  const { t, locale } = useI18n();
  const { profile, session } = useAuth();
  const { current } = useClubs();
  const clubId = current?.id ?? null;
  const coach = canCoach(current?.role);
  const userId = session?.user.id ?? '';

  const { data, error } = useLoad(async () => {
    if (!clubId || !userId) return null;
    const now = Date.now();
    const [events, mine, anns, seenAt] = await Promise.all([
      loadEvents(clubId, new Date(now).toISOString(), new Date(now + 14 * DAY).toISOString()),
      loadMyPlayers(userId),
      loadAnnouncements(clubId, 50),
      loadSeenAt(clubId, userId),
    ]);
    const active = events.filter((e) => !e.cancelled_at);
    const att = await loadAttendance(active.map((e) => e.id), mine.map((p) => p.id));
    const pending = active.filter((e) => playersInEvent(e, mine).some((p) => !att.find((a) => a.event_id === e.id && a.player_id === p.id)?.rsvp));
    const forMe = anns.filter((a) => isForMe(a, mine, coach));
    const images = await signImages(forMe.slice(0, 3).map((a) => a.image_path)).catch(() => ({}) as Record<string, string>);
    return {
      mine,
      att,
      pending,
      next: active.filter((e) => !pending.includes(e)).slice(0, 3),
      anns: forMe.slice(0, 3),
      unread: forMe.filter((a) => isUnread(a, seenAt, userId)).length,
      seenAt,
      images,
    };
  }, [clubId, userId, coach]);

  return (
    <Screen centerTitle={<ClubBanner name={current?.name ?? t('common.appName')} url={current?.logoUrl} />} headerLeft={<SideMenuButton />} headerRight={<NotificationBell />} tab>
      <ErrorText message={error} />
      <Card>
        <ThemedText type="subtitle">{t('home.hello', { name: profile?.display_name ?? '' })}</ThemedText>
        {current ? <ThemedText themeColor="textSecondary">{t('home.yourRole', { role: t(roleKey(current.role)) })}</ThemedText> : null}
      </Card>

      {data?.mine.length ? (
        <Section title={t('home.myPlayers')}>
          {data.mine.map((p) => (
            <ListItem key={p.id} title={p.name} subtitle={p.self ? t('home.me') : undefined} href={{ pathname: '/player/[id]', params: { id: p.id } }} />
          ))}
        </Section>
      ) : null}

      {data?.pending.length ? (
        <Section title={t('home.toReply', { n: data.pending.length })}>
          {data.pending.map((e) => (
            <EventItem key={e.id} e={e} mine={data.mine} att={data.att} locale={locale} />
          ))}
        </Section>
      ) : null}

      {data?.next.length ? (
        <Section title={t('home.next')}>
          {data.next.map((e) => (
            <EventItem key={e.id} e={e} mine={data.mine} att={data.att} locale={locale} />
          ))}
        </Section>
      ) : null}

      <Section
        title={data?.unread ? t('home.announcementsUnread', { n: data.unread }) : t('announce.title')}
        action={<Button compact variant="ghost" label={t('home.all')} onPress={() => router.push('/announcements')} />}>
        {data && !data.anns.length ? <EmptyState icon="megaphone-outline" text={t('announce.none')} /> : null}
        {data?.anns.map((a) => (
          <AnnouncementCard key={a.id} a={a} seenAt={data.seenAt} userId={userId} coach={false} imageUrl={a.image_path ? data.images[a.image_path] : undefined} />
        ))}
        {coach ? <Button variant="secondary" icon="add" label={t('announce.new')} onPress={() => router.push('/announcement/edit')} /> : null}
      </Section>
    </Screen>
  );
}
