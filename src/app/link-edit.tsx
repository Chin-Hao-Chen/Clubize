import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, Empty, ErrorView, Loading, Screen } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { LINK_KINDS, normalizeUrl, type LinkKind } from '@/lib/club-info';
import { deleteLink, loadLink, saveLink, type ClubLink } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { confirmAction } from '@/lib/confirm';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';
import { useSaveAndBack } from '@/lib/use-save-and-back';

/** 新增或編輯官方連結（有 id 是編輯），只有管理員能用；「其他」要自訂名稱。 */
function LinkEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t2 } = useLang();
  const { current } = useClubs();
  const { data, error, reload } = useLoad(async () => (id ? loadLink(id) : null), [id]);
  const title = <Stack.Screen options={{ title: t2(id ? 'clubLinks.edit' : 'clubLinks.add') }} />;
  if (!current || !canManage(current.role)) return <Screen>{title}<Empty text={t2('errors.notAdmin')} /></Screen>;
  if (error) return <>{title}<ErrorView error={error} onRetry={reload} /></>;
  if (id && !data) return <>{title}<Loading /></>;
  return <>{title}<LinkForm clubId={current.id} link={data} /></>;
}

function LinkForm({ clubId, link }: { clubId: string; link: ClubLink | null }) {
  const { t, t2 } = useLang();
  const { run, busy } = useSaveAndBack();
  const [kind, setKind] = useState<LinkKind>(link?.kind ?? 'facebook');
  const [label, setLabel] = useState(link?.label ?? '');
  const [url, setUrl] = useState(link?.url ?? '');
  const [badUrl, setBadUrl] = useState(false);
  const ready = !!url.trim() && (kind !== 'other' || !!label.trim());

  const save = () => {
    const clean = normalizeUrl(url);
    setBadUrl(!clean);
    if (clean) return run(() => saveLink(clubId, { id: link?.id, kind, label, url: clean }));
  };
  const askDelete = async (l: ClubLink) => {
    if (await confirmAction(t2('clubLinks.delete'), l.url, t2('clubLinks.delete'), t('common.cancel'))) await run(() => deleteLink(l.id));
  };
  return (
    <Screen>
      <Card>
        <ChoiceChips label={t2('clubLinks.kindLabel')} options={LINK_KINDS.map((k) => ({ key: k, label: t2(`clubLinks.kind.${k}`) }))} value={kind} onChange={setKind} />
        {kind === 'other' ? <TextField label={t2('clubLinks.label')} value={label} onChangeText={setLabel} maxLength={40} /> : null}
        <TextField
          label={t2('clubLinks.url')}
          value={url}
          onChangeText={setUrl}
          maxLength={300}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="facebook.com/…"
          error={badUrl ? t2('clubLinks.invalidUrl') : null}
        />
      </Card>
      <Button icon="checkmark" label={t2('common.save')} disabled={busy || !ready} onPress={save} />
      {link ? <Button variant="danger" icon="trash-outline" label={t2('clubLinks.delete')} disabled={busy} onPress={() => askDelete(link)} /> : null}
    </Screen>
  );
}

export default function LinkEditRoute() {
  return <RequireRepo fallback={<Loading />}><LinkEditScreen /></RequireRepo>;
}
