import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { isUnread, type Announcement } from '@/lib/announcements';

// 一則公告：置頂、未讀標示、對象球隊；內容太長時先收合，點一下展開
export function AnnouncementCard({
  a,
  seenAt,
  userId,
  coach,
  imageUrl,
  collapsed = true,
}: {
  a: Announcement;
  seenAt: string | null;
  userId: string;
  coach: boolean;
  imageUrl?: string;
  collapsed?: boolean;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(!collapsed);
  const [zoom, setZoom] = useState(false);
  const teams = a.announcement_teams.map((x) => x.teams?.name).filter(Boolean).join(' · ');
  const long = a.body.length > 160 || a.body.split('\n').length > 4;
  return (
    <Card>
      {imageUrl ? (
        <Pressable accessibilityRole="imagebutton" onPress={() => setZoom(true)} style={styles.coverBox}>
          <Image source={{ uri: imageUrl }} style={styles.cover} contentFit="cover" transition={150} />
        </Pressable>
      ) : null}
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
      {imageUrl ? (
        <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)}>
          <Pressable style={styles.zoom} onPress={() => setZoom(false)}>
            <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} contentFit="contain" />
          </Pressable>
        </Modal>
      ) : null}
      {coach ? <Button compact variant="secondary" icon="create-outline" label={t('announce.edit')} onPress={() => router.push({ pathname: '/announcement/edit', params: { id: a.id } })} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  // 封面圖放在卡片內距裡、寬度填滿、圓角裁切，不會超出卡片邊框
  coverBox: { width: '100%', borderRadius: Radius.md, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 16 / 9 },
  zoom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
});
