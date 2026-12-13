import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PostRow } from '@/components/domain';
import { Button, Card, Divider, Empty, ErrorView, Loading, Screen, Segmented } from '@/components/ui';
import { usePermissions, usePosts, useTeams } from '@/data/queries';
import type { PostFilter } from '@/data/repository';
import { useLang } from '@/i18n/useLang';

export default function NewsListScreen() {
  const { t } = useLang();
  const perms = usePermissions();
  const [filter, setFilter] = useState<PostFilter>('all');
  const posts = usePosts(filter);
  const teams = useTeams();

  return (
    <Screen onRefresh={() => posts.refetch()}>
      {perms.canCreate ? <Button label={t('editor.newPost')} icon="create-outline" onPress={() => router.push('/news/edit')} /> : null}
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
