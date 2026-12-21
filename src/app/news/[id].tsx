import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { postTone } from '@/components/domain';
import { Button, Card, Chip, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useConfirmRead, usePermissions, usePost, usePostRead, useReadReceipt, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { formatFullDate } from '@/lib/dates';

export default function NewsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L, lang, isFallback } = useLang();
  const post = usePost(id);
  const read = usePostRead(id);
  const receipt = useReadReceipt(post.data?.requiresAck ? id : undefined);
  const confirm = useConfirmRead();
  const teams = useTeams();
  const perms = usePermissions();

  if (post.isLoading) return <Loading />;
  if (post.error) return <ErrorView error={post.error} onRetry={post.refetch} />;
  const p = post.data!;
  const team = teams.data?.find((x) => x.id === p.teamId);
  const done = read.data || confirm.isSuccess;

  return (
    <Screen>
      {p.imageUrl ? <Image source={{ uri: p.imageUrl }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} contentFit="cover" accessibilityLabel={L(p.title)} /> : null}
      <Card>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={t(`postKind.${p.kind}`)} tone={postTone[p.kind]} />
          {p.pinned ? <Chip label={t('news.pinned')} tone="warn" /> : null}
        </View>
        <T variant="title">{L(p.title)}</T>
        <T variant="small">{`${team ? L(team.name) : t('news.filterClub')} · ${formatFullDate(p.publishedAt, lang)}`}</T>
        {isFallback(p.body) ? <T variant="caption">{t('news.onlyEnglish')}</T> : null}
        <T>{L(p.body)}</T>
      </Card>

      {p.requiresAck && perms.isMember ? (
        <Card>
          <Button
            label={done ? t('news.readConfirmed') : t('news.confirmRead')}
            icon={done ? 'checkmark-circle' : 'checkmark-circle-outline'}
            selected={!!done}
            variant="secondary"
            disabled={!!done || confirm.isPending}
            onPress={() => confirm.mutate(p.id, { onError: (e) => showError(t('common.error'), e.message) })}
          />
          {receipt.data ? <T variant="small">{t('news.readReceipt', { read: receipt.data.readBy, total: receipt.data.audience })}</T> : null}
        </Card>
      ) : null}

      {perms.canEditTeam(p.teamId) ? (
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
