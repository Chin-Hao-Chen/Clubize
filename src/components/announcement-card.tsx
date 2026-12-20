import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill } from '@/components/ui';
import { useI18n } from '@/i18n';
import { isUnread, type Announcement } from '@/lib/announcements';

// 一則公告：置頂、未讀標示、對象球隊；內容太長時先收合，點一下展開
export function AnnouncementCard({ a, seenAt, userId, coach, collapsed = true }: { a: Announcement; seenAt: string | null; userId: string; coach: boolean; collapsed?: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(!collapsed);
  const teams = a.announcement_teams.map((x) => x.teams?.name).filter(Boolean).join(' · ');
  const long = a.body.length > 160 || a.body.split('\n').length > 4;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {a.pinned ? <Pill label={t('announce.pinned')} tone="lamp" /> : null}
        {isUnread(a, seenAt, userId) ? <Pill label={t('announce.unread')} tone="accent" dot /> : null}
        <Pill label={teams || t('announce.everyone')} />
      </View>
      <ThemedText type="headline">{a.title}</ThemedText>
      {a.body ? (
        <Pressable disabled={!long} onPress={() => setOpen(!open)}>
          <ThemedText numberOfLines={open ? undefined : 4}>{a.body}</ThemedText>
          {long ? (
            <ThemedText type="smallBold" themeColor="textSecondary">
              {open ? t('announce.less') : t('announce.more')}
            </ThemedText>
          ) : null}
        </Pressable>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {new Date(a.created_at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
      </ThemedText>
      {coach ? <Button compact variant="secondary" icon="create-outline" label={t('announce.edit')} onPress={() => router.push({ pathname: '/announcement/edit', params: { id: a.id } })} /> : null}
    </Card>
  );
}
