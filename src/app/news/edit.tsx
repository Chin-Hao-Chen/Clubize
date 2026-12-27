import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { MultiChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useRepo, RequireRepo } from '@/data/DataProvider';
import { useDeletePost, useMe, usePost, useSavePost, useTeams } from '@/data/queries';
import type { Post, PostInput } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { pickAnnouncementImage } from '@/lib/announcement-image';
import { confirmAction, showError } from '@/lib/confirm';
import { canCoach } from '@/lib/roles';
import { radius } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

/** 寫或修改公告：對象（全俱樂部或指定球隊）、標題、內容、圖片、置頂。 */
function EditPostScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const post = usePost(id ?? '');
  const me = useMe();
  const teams = useTeams();
  if ((id && post.isLoading) || me.isLoading || teams.isLoading) return <Loading />;
  if (id && post.error) return <ErrorView error={post.error} onRetry={post.refetch} />;
  return <PostForm key={id ?? 'new'} existing={id ? post.data : undefined} />;
}

function PostForm({ existing }: { existing?: Post }) {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const me = useMe();
  const teams = useTeams();
  const repo = useRepo();
  const save = useSavePost();
  const remove = useDeletePost();

  const [teamIds, setTeamIds] = useState<string[]>(existing?.teamIds ?? []);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [needsAck, setNeedsAck] = useState(existing?.needsAck ?? false);
  const [tried, setTried] = useState(false);
  // 圖片：已存的、剛選的本機檔，或沒有
  const [photo, setPhoto] = useState<{ uri: string; path: string | null } | null>(
    existing?.imagePath ? { uri: existing.imageUrl ?? '', path: existing.imagePath } : null,
  );
  const [uploading, setUploading] = useState(false);

  const errors = {
    title: !title.trim() ? t('editor.required') : null,
    body: !body.trim() ? t('editor.required') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e: string | null) => (tried ? e : null);

  if (!canCoach(me.data?.role)) return <ErrorView error={t('editor.notAllowed')} />;

  const choosePhoto = async () => {
    try {
      const uri = await pickAnnouncementImage();
      if (uri) setPhoto({ uri, path: null });
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };

  const onSave = async () => {
    setTried(true);
    if (!valid) return;
    let imagePath = photo?.path ?? null;
    if (photo && !photo.path) {
      setUploading(true);
      try {
        imagePath = (await repo.uploadPostImage(photo.uri)).path;
      } catch (e) {
        showError(t('common.error'), e instanceof Error ? e.message : String(e));
        return;
      } finally {
        setUploading(false);
      }
    }
    const input: PostInput = { teamIds, title: title.trim(), body: body.trim(), pinned, imagePath, needsAck };
    save.mutate(
      { postId: existing?.id ?? null, input },
      {
        onSuccess: (newId) => {
          if (existing) router.back();
          else router.replace({ pathname: '/news/[id]', params: { id: newId } });
        },
        onError: (e) => showError(t('common.error'), e.message),
      },
    );
  };

  const onDelete = async () => {
    if (!existing) return;
    if (!(await confirmAction(t('editor.deletePostTitle'), t('editor.deletePostBody'), t('editor.delete'), t('common.cancel')))) return;
    remove.mutate(existing.id, {
      onSuccess: () => router.dismissTo('/news'),
      onError: (e) => showError(t('common.error'), e.message),
    });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: existing ? t('editor.editPost') : t('editor.newPost') }} />
      <Screen>
        <Card>
          <MultiChips
            label={t('editor.postFor')}
            options={(teams.data ?? []).filter((x) => !x.archived).map((x) => ({ key: x.id, label: x.name }))}
            value={teamIds}
            onChange={setTeamIds}
            hint={t2('announce.audienceHint')}
          />
        </Card>

        <Card>
          <TextField label={t('editor.titleField')} value={title} onChangeText={setTitle} error={show(errors.title)} maxLength={140} />
          <TextField label={t('editor.body')} value={body} onChangeText={setBody} multiline error={show(errors.body)} />
        </Card>

        <Card>
          <T variant="smallStrong">{t2('announce.image')}</T>
          {photo ? (
            <>
              <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" accessibilityLabel={t2('announce.image')} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button label={t2('announce.changeImage')} icon="images-outline" variant="secondary" onPress={choosePhoto} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={t2('announce.removeImage')} icon="trash-outline" variant="secondary" onPress={() => setPhoto(null)} />
                </View>
              </View>
            </>
          ) : (
            <Button label={t2('announce.addImage')} icon="image-outline" variant="secondary" onPress={choosePhoto} />
          )}
        </Card>

        <Card>
          <SwitchRow label={t('editor.pinned')} hint={t('editor.pinnedHint')} value={pinned} onChange={setPinned} />
          <SwitchRow label={t('news.askAck')} hint={t('news.askAckHint')} value={needsAck} onChange={setNeedsAck} />
          {!existing ? <T variant="caption">{t('editor.notifyPost')}</T> : null}
        </Card>

        <Button
          label={uploading || save.isPending ? t('common.saving') : existing ? t('editor.save') : t('editor.publish')}
          icon="send"
          onPress={onSave}
          disabled={save.isPending || uploading}
        />
        {tried && !valid ? <T variant="small" color={colors.danger}>{t('editor.fixErrors')}</T> : null}
        {existing ? <Button label={t('editor.delete')} icon="trash-outline" variant="danger" onPress={onDelete} disabled={remove.isPending} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md },
});

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function EditPostScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <EditPostScreen />
    </RequireRepo>
  );
}
