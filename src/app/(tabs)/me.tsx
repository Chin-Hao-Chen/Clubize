import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { TextField } from '@/components/form';
import { Avatar, Button, Card, Chip, Divider, Row, Screen, Segmented, SectionHeader, T } from '@/components/ui';
import { useMe, useTeams } from '@/data/queries';
import { LANGS, type Lang } from '@/data/types';
import { LANGUAGE_NAMES, setLanguage } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { canChangePassword, signInMethods } from '@/lib/account';
import { useAuth } from '@/lib/auth';
import { logoInitial } from '@/lib/club-logo-initial';
import { useClubs } from '@/lib/clubs';
import { showError } from '@/lib/confirm';
import { canCoach, canManage, roleKey } from '@/lib/roles';
import { useTheme, type ThemePreference } from '@/theme/ThemeProvider';

/** 「我」：名稱與角色、我的小孩、俱樂部、外觀、語言、帳號。 */
export default function MeScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { t, t2, lang } = useLang();
  const { session, profile, saveName, signOut } = useAuth();
  const { clubs, current, select } = useClubs();
  const me = useMe();
  const teams = useTeams();
  const methods = signInMethods(session?.user);
  const name = profile?.display_name ?? me.data?.displayName ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    try {
      await saveName(draft);
      setDraft(null);
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const children = me.data?.children ?? [];
  const own = me.data?.ownPlayers ?? [];
  const teamName = (id: string) => teams.data?.find((x) => x.id === id)?.name;

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar url={null} text={logoInitial(name || '?')} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{name || '—'}</T>
            {session?.user.email ? <T variant="small">{session.user.email}</T> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {me.data ? <Chip label={t2(roleKey(me.data.role))} tone={me.data.role === 'admin' ? 'purple' : me.data.role === 'staff' ? 'blue' : 'neutral'} /> : null}
              {children.length ? <Chip label={t('me.parentOf', { names: children.map((c) => c.firstName).join('、') })} tone="orange" /> : null}
              {own.length ? <Chip label={t('player.title')} tone="ok" /> : null}
            </View>
          </View>
        </View>
        {draft === null ? (
          <Button label={t2('me.editName')} icon="create-outline" variant="secondary" onPress={() => setDraft(name)} />
        ) : (
          <>
            <TextField label={t2('me.name')} value={draft} onChangeText={setDraft} maxLength={60} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label={t('common.cancel')} variant="secondary" onPress={() => setDraft(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label={t2('common.save')} onPress={save} disabled={saving || !draft.trim() || draft.trim() === name} />
              </View>
            </View>
          </>
        )}
      </Card>

      {children.length || own.length ? (
        <Card>
          <SectionHeader title={t('me.children')} />
          {[...own, ...children].map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Avatar url={null} text={c.jerseyNumber ?? logoInitial(c.firstName)} />}
                title={`${c.firstName} ${c.lastName}`.trim()}
                subtitle={c.teamIds.map(teamName).filter(Boolean).join('、')}
                onPress={() => openPlayer(c.id)}
              />
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionHeader title={t2('me.myClubs')} />
        {clubs.map((c, i) => (
          <View key={c.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Avatar url={c.logoUrl} text={logoInitial(c.name)} size={32} />}
              title={c.name}
              subtitle={t2(roleKey(c.role))}
              onPress={() => select(c.id)}
              chevron={false}
              right={c.id === current?.id ? <Ionicons name="checkmark" size={22} color={colors.accentText} accessibilityLabel={t('common.selected')} /> : undefined}
            />
          </View>
        ))}
        {canCoach(current?.role) ? (
          <>
            <Row title={t('members.title')} subtitle={t('members.manageHint')} onPress={() => router.push('/members')} left={<Ionicons name="people-outline" size={20} color={colors.accentText} />} />
            <Row title={t('requests.title')} onPress={() => router.push('/requests')} left={<Ionicons name="person-add-outline" size={20} color={colors.accentText} />} />
          </>
        ) : null}
        {canManage(current?.role) ? (
          <Row
            title={t2('club.manage')}
            subtitle={t2('club.manageHint')}
            onPress={() => router.push('/club-manage')}
            left={<Ionicons name="settings-outline" size={20} color={colors.accentText} />}
          />
        ) : null}
        <Row title={t2('club.joinAnother')} onPress={() => router.push('/join')} left={<Ionicons name="enter-outline" size={20} color={colors.accentText} />} />
        <Row title={t2('club.createAnother')} onPress={() => router.push('/create-club')} left={<Ionicons name="add-circle-outline" size={20} color={colors.accentText} />} />
      </Card>

      <Card>
        <SectionHeader title={t('me.appearance')} />
        <Segmented<ThemePreference>
          options={[
            { key: 'light', label: t('me.themeLight') },
            { key: 'dark', label: t('me.themeDark') },
            { key: 'system', label: t('me.themeSystem') },
          ]}
          value={preference}
          onChange={setPreference}
        />
      </Card>

      <Card>
        <SectionHeader title={t('me.language')} />
        {LANGS.map((l: Lang, i) => (
          <View key={l}>
            {i > 0 ? <Divider /> : null}
            <Row
              title={LANGUAGE_NAMES[l]}
              onPress={() => setLanguage(l)}
              chevron={false}
              right={l === lang ? <Ionicons name="checkmark" size={22} color={colors.accentText} accessibilityLabel={t('common.selected')} /> : undefined}
            />
          </View>
        ))}
      </Card>

      <Card>
        <SectionHeader title={t2('me.account')} />
        {canChangePassword(methods) ? (
          <>
            <Row title={t2('me.changePassword')} onPress={() => router.push('/change-password')} left={<Ionicons name="key-outline" size={20} color={colors.accentText} />} />
            <Divider />
          </>
        ) : null}
        <Row title={t('privacy.title')} onPress={() => router.push('/privacy')} left={<Ionicons name="shield-checkmark-outline" size={20} color={colors.accentText} />} />
        <Divider />
        <Row title={t('me.signOut')} onPress={signOut} chevron={false} left={<Ionicons name="log-out-outline" size={20} color={colors.danger} />} />
      </Card>

      <T variant="caption" style={{ textAlign: 'center' }}>{t('me.version', { version: Constants.expoConfig?.version ?? '' })}</T>
    </Screen>
  );
}
