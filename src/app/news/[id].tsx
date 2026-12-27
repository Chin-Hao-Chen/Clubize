import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { MyAck, ReadReport } from '@/components/announcement-ack';
import { Button, Card, Chip, ErrorView, Loading, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useMe, usePost, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { formatFullDate } from '@/lib/dates';
import { canCoach } from '@/lib/roles';

/** 公告內容：圖片、置頂、對象、日期、內文；教練與管理員可編輯。 */
function NewsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useLang();
  const post = usePost(id);
  const teams = useTeams();
  const me = useMe();

  if (post.isLoading) return <Loading />;
  if (post.error) return <ErrorView error={post.error} onRetry={post.refetch} />;
  const p = post.data!;
  const names = (teams.data ?? []).filter((x) => p.teamIds.includes(x.id)).map((x) => x.name);
  const audience = p.teamIds.length === 0 ? t('news.filterClub') : names.join('、');

  return (
    <Screen>
      {p.imageUrl ? <Image source={{ uri: p.imageUrl }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} contentFit="cover" accessibilityLabel={p.title} /> : null}
      <Card>
        {p.pinned || p.needsAck ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {p.pinned ? <Chip label={t('news.pinned')} tone="warn" /> : null}
            {p.needsAck ? <Chip label={t('news.needsAck')} tone="warn" /> : null}
          </View>
        ) : null}
        <T variant="title">{p.title}</T>
        <T variant="small">{`${audience} · ${formatFullDate(p.createdAt, lang)}`}</T>
        <T>{p.body}</T>
      </Card>

      {p.needsAck ? <MyAck postId={p.id} /> : null}
      {p.needsAck && canCoach(me.data?.role) ? <ReadReport postId={p.id} /> : null}

      {canCoach(me.data?.role) ? (
        <Button
          label={t('editor.editPost')}
          icon="create-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: '/news/edit', params: { id: p.id } })}
        />
      ) : null}
    </Screen>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function NewsDetailScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <NewsDetailScreen />
    </RequireRepo>
  );
}
