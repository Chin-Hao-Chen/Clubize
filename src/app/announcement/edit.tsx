import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConfirmButton } from '@/components/confirm-button';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, MultiChips, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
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
    return { teams, a };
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

function AnnouncementForm({ clubId, id, teams, a }: { clubId: string; id?: string; teams: Team[]; a: Announcement | null }) {
  const { t } = useI18n();
  const initialTeams = a?.announcement_teams.map((x) => x.team_id) ?? [];
  const [title, setTitle] = useState(a?.title ?? '');
  const [body, setBody] = useState(a?.body ?? '');
  const [pinned, setPinned] = useState(a?.pinned ?? false);
  const [audience, setAudience] = useState<'all' | 'teams'>(initialTeams.length ? 'teams' : 'all');
  const [teamIds, setTeamIds] = useState<string[]>(initialTeams);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);


  const ready = !!title.trim() && (audience === 'all' || teamIds.length > 0);

  async function save() {
    setBusy('save');
    setError(null);
    try {
      await rpc('save_announcement', {
        p_id: id ?? null,
        p_club_id: clubId,
        p_title: title.trim(),
        p_body: body,
        p_pinned: pinned,
        p_team_ids: audience === 'all' ? [] : teamIds,
      });
      router.back();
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
    else router.back();
  }

  return (
    <Screen>
      <ErrorText message={error} />
      <Card>
        <Field label={t('announce.titleLabel')} value={title} onChangeText={setTitle} maxLength={80} />
        <Field label={t('announce.body')} value={body} onChangeText={setBody} maxLength={4000} multiline style={{ minHeight: 160, textAlignVertical: 'top' }} />
      </Card>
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
