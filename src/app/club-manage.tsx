import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ClubLogo } from '@/components/v2/club-logo';
import { ConfirmButton } from '@/components/v2/confirm-button';
import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, ListItem, Screen, Section, Segmented } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { pickClubLogo, setClubLogo } from '@/lib/club-logo';
import { useClubs } from '@/lib/clubs';
import { canManage, ROLES, roleKey, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Invite = { code: string; role: Role; expires_at: string };

// 俱樂部管理（只有管理員）：名稱、logo、邀請成員、有效的邀請
export default function ClubManageScreen() {
  const { t, locale } = useI18n();
  const { current, refresh } = useClubs();
  const clubId = current?.id ?? null;
  const admin = canManage(current?.role);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [name, setName] = useState<string | null>(null);

  const { data, error: loadError, reload } = useLoad(async () => {
    if (!clubId || !admin) return { invites: [] as Invite[] };
    const invites = await must<Invite[]>(
      supabase
        .from('invites')
        .select('code, role, expires_at')
        .eq('club_id', clubId)
        .is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }),
    );
    return { invites };
  }, [clubId, admin]);

  // 呼叫資料庫函式；成功後重新整理，失敗顯示錯誤
  async function run(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, after?: () => Promise<void>) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    await after?.();
    await reload();
  }

  if (!current || !clubId || !admin) return null;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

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

  async function createInvite() {
    setBusy('invite');
    setError(null);
    const { data: inv, error: e } = await supabase.rpc('create_invite', { p_club_id: clubId, p_role: inviteRole });
    setBusy(null);
    if (e) return setError(e.message);
    router.push({ pathname: '/invite/[code]', params: { code: (inv as Invite).code } });
  }

  return (
    <Screen>
      <ErrorText message={error ?? loadError} />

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

      <Section title={t('club.invite')}>
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            {t('club.inviteRole')}
          </ThemedText>
          <Segmented options={ROLES.map((r) => ({ value: r, label: t(roleKey(r)) }))} value={inviteRole} onChange={setInviteRole} />
          <Button icon="qr-code" label={t('club.createInvite')} onPress={createInvite} busy={busy === 'invite'} />
        </Card>
        <ThemedText type="label" themeColor="textSecondary">
          {t('club.activeInvites')}
        </ThemedText>
        {data?.invites.length ? (
          data.invites.map((inv) => (
            <Card key={inv.code}>
              <ListItem
                title={inv.code}
                subtitle={`${t(roleKey(inv.role))} · ${t('club.expires', { date: date(inv.expires_at) })}`}
                href={{ pathname: '/invite/[code]', params: { code: inv.code } }}
              />
              <ConfirmButton
                label={t('club.revoke')}
                compact
                busy={busy === `rv-${inv.code}`}
                onConfirm={() => run(`rv-${inv.code}`, () => supabase.rpc('revoke_invite', { p_code: inv.code }))}
              />
            </Card>
          ))
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {t('club.noInvites')}
          </ThemedText>
        )}
      </Section>
    </Screen>
  );
}
