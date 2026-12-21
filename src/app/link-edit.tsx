import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConfirmButton } from '@/components/confirm-button';
import { Button, Card, ErrorText, Field, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { LINK_KINDS, normalizeUrl, type LinkKind } from '@/lib/club-info';
import { deleteLink, loadLink, saveLink, type ClubLink } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { useLoad } from '@/lib/use-load';

// 新增或編輯官方連結（有 id＝編輯），只有管理員進得來；「其他」要自訂名稱
export default function LinkEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const { data, error } = useLoad(async () => (id ? loadLink(id) : null), [id]);
  return (
    <>
      <Stack.Screen options={{ title: id ? t('clubLinks.edit') : t('clubLinks.add') }} />
      {!id || data ? (
        <LinkForm clubId={current?.id ?? ''} l={data ?? null} />
      ) : (
        <Screen>
          <ErrorText message={error} />
        </Screen>
      )}
    </>
  );
}

function LinkForm({ clubId, l }: { clubId: string; l: ClubLink | null }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<LinkKind>(l?.kind ?? 'facebook');
  const [label, setLabel] = useState(l?.label ?? '');
  const [url, setUrl] = useState(l?.url ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = !!url.trim() && (kind !== 'other' || !!label.trim());

  async function run(what: string, f: () => Promise<unknown>) {
    setBusy(what);
    setError(null);
    try {
      await f();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function save() {
    const clean = normalizeUrl(url);
    if (!clean) return setError(t('clubLinks.invalidUrl'));
    run('save', () => saveLink(clubId, { id: l?.id, kind, label, url: clean }));
  }

  return (
    <Screen>
      <ErrorText message={error} />
      <Section title={t('clubLinks.kindLabel')}>
        <Segmented wrap options={LINK_KINDS.map((k) => ({ value: k, label: t(`clubLinks.kind.${k}`) }))} value={kind} onChange={setKind} />
      </Section>
      <Card>
        {kind === 'other' ? <Field label={t('clubLinks.label')} value={label} onChangeText={setLabel} maxLength={40} /> : null}
        <Field
          label={t('clubLinks.url')}
          value={url}
          onChangeText={setUrl}
          maxLength={300}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="facebook.com/…"
        />
      </Card>
      <Button icon="checkmark" label={t('common.save')} disabled={!ready} busy={busy === 'save'} onPress={save} />
      {l ? <ConfirmButton label={t('clubLinks.delete')} busy={busy === 'delete'} onConfirm={() => run('delete', () => deleteLink(l.id))} /> : null}
    </Screen>
  );
}
