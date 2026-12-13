import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { ChoiceChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useDeletePost, usePermissions, usePost, useSavePost, useTeams } from '@/data/queries';
import type { Post, PostInput, PostKind, Visibility } from '@/data/types';
import { withLocalized } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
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

  const teamId = team === CLUB ? null : team;
  const defaultVis: Visibility = kind === 'notice' ? (teamId ? 'team' : 'members') : 'public';
  const rawVis = visibility ?? defaultVis;
  const vis: Visibility = !teamId && rawVis === 'team' ? 'members' : rawVis;

  const errors = {
    team: team === null ? t('editor.required') : null,
    title: !title.trim() ? t('editor.required') : null,
    body: !body.trim() ? t('editor.required') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e: string | null) => (tried ? e : null);

  if (!perms.canCreate || (existing && !perms.canEditTeam(existing.teamId))) {
    return <ErrorView error={t('editor.notAllowed')} />;
  }

  const onSave = () => {
    setTried(true);
    if (!valid) return;
    const input: PostInput = {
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

        <Button label={save.isPending ? t('common.saving') : existing ? t('editor.save') : t('editor.publish')} icon="send" onPress={onSave} disabled={save.isPending} />
        {tried && !valid ? <T variant="small" color={colors.danger}>{t('editor.fixErrors')}</T> : null}
        {existing ? <Button label={t('editor.delete')} icon="trash-outline" variant="danger" onPress={onDelete} disabled={remove.isPending} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
