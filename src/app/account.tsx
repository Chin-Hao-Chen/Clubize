import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/form';
import { Avatar, Button, Card, Chip, Divider, Loading, Row, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, useMe } from '@/data/queries';
import type { PlayerName } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { canChangePassword, pendingEmail, signInMethods } from '@/lib/account';
import { useAuth } from '@/lib/auth';
import { accountErrorKey } from '@/lib/children';
import { logoInitial } from '@/lib/club-logo-initial';
import { confirmAction, showError } from '@/lib/confirm';
import { roleKey } from '@/lib/roles';
import { useTheme } from '@/theme/ThemeProvider';

/** 帳號：名字、Email、密碼、隱私權、登出、刪除帳號。從「我」分頁最下面進來。 */
function AccountScreen() {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const { session, profile, saveName, signOut, refreshUser } = useAuth();
  const me = useMe();
  // 用 Email 登入的人才能自己更換 Email 和密碼
  const ownsLogin = canChangePassword(signInMethods(session?.user));
  const email = session?.user.email;
  const waiting = pendingEmail(session?.user);
  const saved: PlayerName = { firstName: profile?.first_name ?? '', lastName: profile?.last_name ?? '' };
  const name = profile?.display_name ?? me.data?.displayName ?? '';
  const [draft, setDraft] = useState<PlayerName | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const del = useClubAction((repo, _v: void) => repo.deleteMyAccount());

  const tryIt = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = accountErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };
  const askDelete = async () => {
    if (await confirmAction(t('me.deleteTitle'), t('me.deleteBody'), t('me.deleteConfirm'), t('common.cancel'))) {
      await tryIt(() => del.mutateAsync());
    }
  };
  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    await tryIt(async () => {
      await saveName({ firstName: draft.firstName.trim(), lastName: draft.lastName.trim() });
      setDraft(null);
    });
    setSaving(false);
  };
  const checkEmail = async () => {
    setChecking(true);
    await tryIt(refreshUser);
    setChecking(false);
  };

  const children = me.data?.children ?? [];
  const own = me.data?.ownPlayers ?? [];

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar url={null} text={logoInitial(name || '?')} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{name || '—'}</T>
            {email ? <T variant="small">{email}</T> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {me.data ? <Chip label={t2(roleKey(me.data.role))} tone={me.data.role === 'admin' ? 'purple' : me.data.role === 'staff' ? 'blue' : 'neutral'} /> : null}
              {children.length ? <Chip label={t('me.parentOf', { names: children.map((c) => c.firstName).join('、') })} tone="orange" /> : null}
              {own.length ? <Chip label={t('player.title')} tone="ok" /> : null}
            </View>
          </View>
        </View>
        {draft === null ? (
          <Button label={t2('me.editName')} icon="create-outline" variant="secondary" onPress={() => setDraft(saved)} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={draft.firstName} onChangeText={(firstName) => setDraft({ ...draft, firstName })} maxLength={40} /></View>
              <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={draft.lastName} onChangeText={(lastName) => setDraft({ ...draft, lastName })} maxLength={40} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label={t('common.cancel')} variant="secondary" onPress={() => setDraft(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label={t2('common.save')} onPress={save} disabled={saving || !draft.firstName.trim() || (draft.firstName.trim() === saved.firstName && draft.lastName.trim() === saved.lastName)} />
              </View>
            </View>
          </>
        )}
      </Card>

      {waiting ? (
        <Card>
          <T variant="bodyStrong">{t2('me.emailPending', { email: waiting })}</T>
          <T variant="small">{t2('me.emailPendingHint')}</T>
          <Button label={t2('me.emailConfirmed')} icon="refresh-outline" variant="secondary" onPress={checkEmail} disabled={checking} />
        </Card>
      ) : null}

      <Card>
        {ownsLogin ? (
          <>
            <Row title={t2('me.changeEmail')} subtitle={email} onPress={() => router.push('/change-email')} left={<Ionicons name="mail-outline" size={20} color={colors.accentText} />} />
            <Divider />
            <Row title={t2('me.changePassword')} onPress={() => router.push('/change-password')} left={<Ionicons name="key-outline" size={20} color={colors.accentText} />} />
            <Divider />
          </>
        ) : email ? (
          <>
            <Row title={email} subtitle={t2('me.emailGoogle')} left={<Ionicons name="logo-google" size={20} color={colors.accentText} />} />
            <Divider />
          </>
        ) : null}
        <Row title={t('privacy.title')} onPress={() => router.push('/privacy')} left={<Ionicons name="shield-checkmark-outline" size={20} color={colors.accentText} />} />
        <Divider />
        <Row title={t('me.signOut')} onPress={signOut} chevron={false} left={<Ionicons name="log-out-outline" size={20} color={colors.danger} />} />
        <Divider />
        <Row title={t('me.deleteAccount')} onPress={askDelete} chevron={false} left={<Ionicons name="trash-outline" size={20} color={colors.danger} />} />
      </Card>
    </Screen>
  );
}

// 登出或刪除帳號後，轉到登入頁之前俱樂部資料已經清空
export default function AccountRoute() {
  return <RequireRepo fallback={<Loading />}><AccountScreen /></RequireRepo>;
}
