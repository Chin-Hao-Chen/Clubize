import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ConfirmButton } from '@/components/confirm-button';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Grow, MultiChips, Row, Screen, Section, Segmented } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { pickAnnouncementImage, removeAnnouncementImage, signImages, uploadAnnouncementImage } from '@/lib/announcement-image';
import { loadAnnouncement, type Announcement } from '@/lib/announcements';
import { useClubs } from '@/lib/clubs';
import { rpc } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { loadTeams, type Team } from '@/lib/teams';
import { useLoad } from '@/lib/use-load';

// 新增或編輯公告（有 id＝編輯）：標題、內容、對象（全俱樂部或指定球隊）、置頂
export default function EditAnnouncementScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const { data, error } = useLoad(async () => {
    const [teams, a] = await Promise.all([loadTeams(clubId), id ? loadAnnouncement(id) : Promise.resolve(null)]);
    const images = a?.image_path ? await signImages([a.image_path]).catch(() => ({}) as Record<string, string>) : {};
    return { teams, a, imageUrl: a?.image_path ? images[a.image_path] : undefined };
  }, [clubId, id]);
  return (
    <>
      <Stack.Screen options={{ title: id ? t('announce.edit') : t('announce.new') }} />
      {data ? (
        <AnnouncementForm clubId={clubId} id={id} {...data} />
      ) : (
        <Screen>
          <ErrorText message={error} />
        </Screen>
      )}
    </>
  );
}

function AnnouncementForm({ clubId, id, teams, a, imageUrl }: { clubId: string; id?: string; teams: Team[]; a: Announcement | null; imageUrl?: string }) {
  const { t } = useI18n();
  const initialTeams = a?.announcement_teams.map((x) => x.team_id) ?? [];
  const [title, setTitle] = useState(a?.title ?? '');
  const [body, setBody] = useState(a?.body ?? '');
  const [pinned, setPinned] = useState(a?.pinned ?? false);
  const [audience, setAudience] = useState<'all' | 'teams'>(initialTeams.length ? 'teams' : 'all');
  const [teamIds, setTeamIds] = useState<string[]>(initialTeams);
  // 圖片：keep＝沿用原本的；新選的圖先存在手機上，按儲存時才上傳
  const [image, setImage] = useState<{ kind: 'keep' } | { kind: 'new'; uri: string } | { kind: 'none' }>(a?.image_path ? { kind: 'keep' } : { kind: 'none' });
  const preview = image.kind === 'new' ? image.uri : image.kind === 'keep' ? imageUrl : undefined;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);


  const ready = !!title.trim() && (audience === 'all' || teamIds.length > 0);

  async function save() {
    setBusy('save');
    setError(null);
    try {
      const oldPath = a?.image_path ?? null;
      const path = image.kind === 'new' ? await uploadAnnouncementImage(clubId, image.uri) : image.kind === 'keep' ? oldPath : null;
      await rpc('save_announcement', {
        p_id: id ?? null,
        p_club_id: clubId,
        p_title: title.trim(),
        p_body: body,
        p_pinned: pinned,
        p_team_ids: audience === 'all' ? [] : teamIds,
        p_image_path: path,
      });
      if (oldPath && oldPath !== path) await removeAnnouncementImage(oldPath).catch(() => {});
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function pick() {
    setBusy('pick');
    setError(null);
    try {
      const uri = await pickAnnouncementImage();
      if (uri) setImage({ kind: 'new', uri });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy('delete');
    const { error: err } = await supabase.from('announcements').delete().eq('id', id!);
    setBusy(null);
    if (err) setError(err.message);
    else {
      await removeAnnouncementImage(a?.image_path).catch(() => {});
      router.back();
    }
  }

  return (
    <Screen>
      <ErrorText message={error} />
      <Card>
        <Field label={t('announce.titleLabel')} value={title} onChangeText={setTitle} maxLength={80} />
        <Field label={t('announce.body')} value={body} onChangeText={setBody} maxLength={4000} multiline style={{ minHeight: 160, textAlignVertical: 'top' }} />
      </Card>
      <Section title={t('announce.image')}>
        {preview ? <Image source={{ uri: preview }} style={styles.preview} contentFit="cover" /> : null}
        <Row>
          <Grow>
            <Button
              variant="secondary"
              icon="image-outline"
              label={preview ? t('announce.changeImage') : t('announce.addImage')}
              busy={busy === 'pick'}
              onPress={pick}
            />
          </Grow>
          {preview ? (
            <Grow>
              <Button variant="secondary" icon="trash-outline" label={t('announce.removeImage')} onPress={() => setImage({ kind: 'none' })} />
            </Grow>
          ) : null}
        </Row>
      </Section>
      <Section title={t('announce.audience')}>
        <Segmented
          options={[
            { value: 'all', label: t('announce.everyone') },
            { value: 'teams', label: t('announce.someTeams') },
          ]}
          value={audience}
          onChange={setAudience}
        />
        {audience === 'teams' ? <MultiChips options={teams.map((x) => ({ value: x.id, label: x.name }))} value={teamIds} onChange={setTeamIds} /> : null}
        <ThemedText type="small" themeColor="textSecondary">
          {t('announce.audienceHint')}
        </ThemedText>
      </Section>
      <Section title={t('announce.pinLabel')}>
        <Segmented
          options={[
            { value: 'no', label: t('announce.notPinned') },
            { value: 'yes', label: t('announce.pinned') },
          ]}
          value={pinned ? 'yes' : 'no'}
          onChange={(v) => setPinned(v === 'yes')}
        />
      </Section>
      <Button icon={id ? 'checkmark' : 'send'} label={id ? t('common.save') : t('announce.publish')} onPress={save} busy={busy === 'save'} disabled={!ready} />
      {id ? <ConfirmButton label={t('announce.delete')} busy={busy === 'delete'} onConfirm={remove} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.md } });
