import { useState } from 'react';
import { View } from 'react-native';

import { ClubLogo } from '@/components/v2/club-logo';
import { ConfirmButton } from '@/components/v2/confirm-button';
import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, Screen, Section } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { pickClubLogo, setClubLogo } from '@/lib/club-logo';
import { useClubs } from '@/lib/clubs';
import { clubDescriptionInput, CLUB_DESCRIPTION_MAX } from '@/lib/club-description';
import { canManage } from '@/lib/roles';
import { supabase } from '@/lib/supabase';

// 俱樂部設定（只有管理員）：名稱、簡介、logo。邀請成員在「成員」頁
export default function ClubManageScreen() {
  const { t } = useI18n();
  const { current, refresh } = useClubs();
  const clubId = current?.id ?? null;
  const admin = canManage(current?.role);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);


  // 呼叫資料庫函式；成功後重新整理，失敗顯示錯誤
  async function run(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, after?: () => Promise<void>) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    await after?.();
  }

  if (!current || !clubId || !admin) return null;

  // 換 logo 或移除：logo 為 null 代表移除；取消選圖時什麼都不做
  async function changeLogo(remove: boolean) {
    setError(null);
    const logo = remove ? null : await pickClubLogo().catch((e: Error) => (setError(e.message), null));
    if (!remove && !logo) return;
    setBusy('logo');
    try {
      await setClubLogo(clubId!, logo, current!.logoPath);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }


  return (
    <Screen>
      <ErrorText message={error} />

      <Section title={t('club.rename')}>
        <Card>
          <Field label={t('club.rename')} value={name ?? current.name} onChangeText={setName} maxLength={60} />
          <Button
            label={t('common.save')}
            variant="secondary"
            disabled={!name?.trim() || name.trim() === current.name}
            busy={busy === 'rename'}
            onPress={() =>
              run('rename', () => supabase.from('clubs').update({ name: name!.trim() }).eq('id', clubId), async () => {
                setName(null);
                await refresh();
              })
            }
          />
        </Card>
      </Section>

      <Section title={t('club.description')}>
        <Card>
          <Field
            label={t('club.descriptionHint')}
            value={description ?? current.description ?? ''}
            onChangeText={setDescription}
            multiline
            maxLength={CLUB_DESCRIPTION_MAX}
            style={{ minHeight: 120, textAlignVertical: 'top' }}
          />
          <Button
            label={t('common.save')}
            variant="secondary"
            disabled={description === null || (description.trim() || null) === (current.description ?? null)}
            busy={busy === 'description'}
            onPress={() => {
              const input = clubDescriptionInput(description ?? '');
              if (!input.ok) return setError(t('club.descriptionTooLong'));
              run('description', () => supabase.from('clubs').update({ description: input.value }).eq('id', clubId), async () => {
                setDescription(null);
                await refresh();
              });
            }}
          />
        </Card>
      </Section>

      <Section title={t('club.logo')}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <ClubLogo name={current.name} url={current.logoUrl} size={72} />
            <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
              {t('club.logoHint')}
            </ThemedText>
          </View>
          <Button
            icon="image-outline"
            label={current.logoPath ? t('club.changeLogo') : t('club.addLogo')}
            variant="secondary"
            busy={busy === 'logo'}
            onPress={() => changeLogo(false)}
          />
          {current.logoPath ? <ConfirmButton label={t('club.removeLogo')} compact busy={busy === 'logo'} onConfirm={() => changeLogo(true)} /> : null}
        </Card>
      </Section>

    </Screen>
  );
}
