import { router } from 'expo-router';
import { RequireRepo } from '@/data/DataProvider';
import { useState } from 'react';
import { View } from 'react-native';

import { PostRow } from '@/components/domain';
import { Button, Card, Divider, Empty, ErrorView, Loading, Screen, Segmented } from '@/components/ui';
import { useMe, usePosts, useTeams } from '@/data/queries';
import type { PostFilter } from '@/data/repository';
import { useLang } from '@/i18n/useLang';
import { canCoach } from '@/lib/roles';

/** 公告列表：全部、全俱樂部、我的球隊。 */
function NewsListScreen() {
  const { t } = useLang();
  const me = useMe();
  const [filter, setFilter] = useState<PostFilter>('all');
  const posts = usePosts(filter);
  const teams = useTeams();

  return (
    <Screen onRefresh={() => posts.refetch()}>
      {canCoach(me.data?.role) ? <Button label={t('editor.newPost')} icon="create-outline" onPress={() => router.push('/news/edit')} /> : null}
      <Segmented
        options={[
          { key: 'all', label: t('news.filterAll') },
          { key: 'club', label: t('news.filterClub') },
          { key: 'mine', label: t('news.filterMine') },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {posts.isLoading ? (
        <Loading />
      ) : posts.error ? (
        <ErrorView error={posts.error} onRetry={posts.refetch} />
      ) : (
        <Card>
          {posts.data?.length ? (
            posts.data.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Divider /> : null}
                <PostRow post={p} teams={teams.data} />
              </View>
            ))
          ) : (
            <Empty text={t('news.empty')} />
          )}
        </Card>
      )}
    </Screen>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function NewsListScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <NewsListScreen />
    </RequireRepo>
  );
}
