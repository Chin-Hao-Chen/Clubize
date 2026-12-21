import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Checkbox, ChoiceChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useRepo } from '@/data/DataProvider';
import { useDeletePost, usePermissions, usePost, useSavePost, useTeams } from '@/data/queries';
import type { Post, PostInput, PostKind, Visibility } from '@/data/types';
import { withLocalized } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { pickPhoto } from '@/lib/images';
import { radius } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const KINDS: PostKind[] = ['notice', 'news', 'report', 'tryout'];
const CLUB = 'club';

/** Write or change an announcement. Works on phones and in the browser. */
export default function EditPostScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const post = usePost(id ?? '');
  const perms = usePermissions();
  const teams = useTeams();
  if ((id && post.isLoading) || perms.loading || teams.isLoading) return <Loading />;
  if (id && post.error) return <ErrorView error={post.error} onRetry={post.refetch} />;
  return <PostForm key={id ?? 'new'} existing={id ? post.data : undefined} />;
}

function PostForm({ existing }: { existing?: Post }) {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const perms = usePermissions();
  const teams = useTeams();
  const repo = useRepo();
  const save = useSavePost();
  const remove = useDeletePost();

  const teamOptions = [
    ...(perms.isClubAdmin ? [{ key: CLUB, label: t('news.filterClub') }] : []),
    ...(teams.data ?? []).filter((x) => perms.canEditTeam(x.id)).map((x) => ({ key: x.id, label: L(x.name) })),
  ];

  const [team, setTeam] = useState<string | null>(existing ? existing.teamId ?? CLUB : perms.staffTeamIds[0] ?? (perms.isClubAdmin ? CLUB : null));
  const [kind, setKind] = useState<PostKind>(existing?.kind ?? 'notice');
  const [visibility, setVisibility] = useState<Visibility | null>(existing?.visibility ?? null);
  const [title, setTitle] = useState(existing ? L(existing.title) : '');
  const [summary, setSummary] = useState(existing?.summary ? L(existing.summary) : '');
  const [body, setBody] = useState(existing ? L(existing.body) : '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [requiresAck, setRequiresAck] = useState(existing?.requiresAck ?? false);
  const [tried, setTried] = useState(false);
  // The photo: either the saved one, a newly picked local file, or none.
  const [photo, setPhoto] = useState<{ uri: string; path: string | null } | null>(
    existing?.imagePath ? { uri: existing.imageUrl ?? '', path: existing.imagePath } : null,
  );
  const [consent, setConsent] = useState(existing?.imagePath ? true : false);
  const [uploading, setUploading] = useState(false);

  const teamId = team === CLUB ? null : team;
  const defaultVis: Visibility = kind === 'notice' ? (teamId ? 'team' : 'members') : 'public';
  const rawVis = visibility ?? defaultVis;
  const vis: Visibility = !teamId && rawVis === 'team' ? 'members' : rawVis;

  const errors = {
    team: team === null ? t('editor.required') : null,
    title: !title.trim() ? t('editor.required') : null,
    body: !body.trim() ? t('editor.required') : null,
    consent: photo && !consent ? t('photo.consentRequired') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e: string | null) => (tried ? e : null);

  if (!perms.canCreate || (existing && !perms.canEditTeam(existing.teamId))) {
    return <ErrorView error={t('editor.notAllowed')} />;
  }

  const choosePhoto = async () => {
    try {
      const uri = await pickPhoto();
      if (uri) {
        setPhoto({ uri, path: null });
        setConsent(false);
      }
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };

  const onSave = async () => {
    setTried(true);
    if (!valid) return;
    const oldPath = existing?.imagePath ?? null;
    let imagePath = photo?.path ?? null;
    if (photo && !photo.path) {
      setUploading(true);
      try {
        imagePath = (await repo.uploadPostImage(photo.uri)).path;
      } catch (e) {
        showError(t('photo.uploadFailed'), e instanceof Error ? e.message : String(e));
        return;
      } finally {
        setUploading(false);
      }
    }
    const input: PostInput = {
      imagePath,
      imageConsent: !!imagePath && consent,
      teamId,
      kind,
      visibility: vis,
      title: withLocalized(existing?.title, lang, title.trim()),
      summary: summary.trim() ? withLocalized(existing?.summary, lang, summary.trim()) : null,
      body: withLocalized(existing?.body, lang, body.trim()),
      pinned,
      requiresAck,
    };
    save.mutate(
      { id: existing?.id, input },
      {
        onSuccess: (newId) => {
          if (oldPath && oldPath !== imagePath) repo.removePostImage(oldPath).catch(() => undefined);
          if (existing) router.back();
          else router.replace({ pathname: '/news/[id]', params: { id: newId } });
        },
        onError: (e) => {
          if (imagePath && imagePath !== oldPath) repo.removePostImage(imagePath).catch(() => undefined);
          showError(t('common.error'), e.message);
        },
      },
    );
  };

  const onDelete = async () => {
    if (!existing) return;
    if (!(await confirmAction(t('editor.deletePostTitle'), t('editor.deletePostBody'), t('editor.delete'), t('common.cancel')))) return;
    remove.mutate(existing.id, {
      onSuccess: () => {
        if (existing.imagePath) repo.removePostImage(existing.imagePath).catch(() => undefined);
        router.dismissTo('/news');
      },
      onError: (e) => showError(t('common.error'), e.message),
    });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: existing ? t('editor.editPost') : t('editor.newPost') }} />
      <Screen>
        <Card>
          <ChoiceChips label={t('editor.postFor')} options={teamOptions} value={team} onChange={setTeam} />
          {show(errors.team) ? <T variant="caption" color={colors.danger}>{errors.team}</T> : null}
          <ChoiceChips label={t('editor.kind')} options={KINDS.map((k) => ({ key: k, label: t(`postKind.${k}`) }))} value={kind} onChange={setKind} />
        </Card>

        <Card>
          <TextField label={t('editor.titleField')} value={title} onChangeText={setTitle} error={show(errors.title)} maxLength={140} />
          <TextField label={t('editor.summary')} value={summary} onChangeText={setSummary} hint={t('editor.summaryHint')} maxLength={240} />
          <TextField label={t('editor.body')} value={body} onChangeText={setBody} multiline error={show(errors.body)} />
        </Card>

        <Card>
          <T variant="smallStrong">{t('photo.title')}</T>
          {photo ? (
            <>
              <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" accessibilityLabel={t('photo.title')} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button label={t('photo.change')} icon="images-outline" variant="secondary" onPress={choosePhoto} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={t('photo.remove')} icon="trash-outline" variant="secondary" onPress={() => setPhoto(null)} />
                </View>
              </View>
              <Checkbox label={t('photo.consent')} value={consent} onChange={setConsent} />
              {show(errors.consent) ? <T variant="caption" color={colors.danger}>{errors.consent}</T> : null}
            </>
          ) : (
            <>
              <Button label={t('photo.add')} icon="image-outline" variant="secondary" onPress={choosePhoto} />
              <T variant="caption">{t('photo.hint')}</T>
            </>
          )}
        </Card>

        <Card>
          <ChoiceChips<Visibility>
            label={t('editor.visibility')}
            options={(['public', 'members', ...(teamId ? ['team' as const] : [])] as Visibility[]).map((k) => ({ key: k, label: t(`visibility.${k}`) }))}
            value={vis}
            onChange={setVisibility}
            hint={t(`visibility.${vis}Hint`)}
          />
          <SwitchRow label={t('editor.pinned')} hint={t('editor.pinnedHint')} value={pinned} onChange={setPinned} />
          <SwitchRow label={t('editor.requiresAck')} hint={t('editor.requiresAckHint')} value={requiresAck} onChange={setRequiresAck} />
          {!existing ? <T variant="caption">{t('editor.notifyPost')}</T> : null}
        </Card>

        <Button
          label={uploading ? t('photo.uploading') : save.isPending ? t('common.saving') : existing ? t('editor.save') : t('editor.publish')}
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
