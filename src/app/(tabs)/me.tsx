import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { Alert, Platform, View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { Badge, Card, Chip, Divider, Row, Screen, Segmented, SectionHeader, T } from '@/components/ui';
import { useRepo } from '@/data/DataProvider';
import { useMe, useTeams } from '@/data/queries';
import { LANGS, type Lang } from '@/data/types';
import { LANGUAGE_NAMES, setLanguage } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { supabase } from '@/lib/supabase';
import { useTheme, type ThemePreference } from '@/theme/ThemeProvider';

/** Me is the only place to change language and appearance. */
export default function MeScreen() {
  const repo = useRepo();
  const { colors, preference, setPreference } = useTheme();
  const { t, L, lang } = useLang();
  const me = useMe();
  const teams = useTeams();

  const staffTeams = (me.data?.staffTeamIds ?? [])
    .map((id) => teams.data?.find((x) => x.id === id))
    .filter((x) => !!x)
    .map((x) => L(x.name));

  const confirm = (title: string, body: string, ok: string, onOk: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${body}`)) onOk();
      return;
    }
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: ok, style: 'destructive', onPress: onOk },
    ]);
  };

  const deleteAccount = () => {
    if (repo.mode === 'demo' || !supabase) {
      if (Platform.OS === 'web') window.alert(t('me.deleteDemo'));
      else Alert.alert(t('me.deleteAccount'), t('me.deleteDemo'));
      return;
    }
    confirm(t('me.deleteTitle'), t('me.deleteBody'), t('me.deleteConfirm'), async () => {
      const { error } = await supabase!.rpc('delete_my_account');
      if (error) Alert.alert(t('common.error'), error.message);
      else await supabase!.auth.signOut();
    });
  };

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="person" size={28} color={colors.muted} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{me.data?.displayName || '—'}</T>
            {staffTeams.length ? <Chip label={t('me.coachOf', { teams: staffTeams.join(', ') })} tone="blue" /> : null}
          </View>
        </View>
      </Card>

      {me.data?.children.length ? (
        <Card>
          <SectionHeader title={t('me.children')} />
          {me.data.children.map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Badge text={c.jerseyNumber ?? '–'} />}
                title={`${c.firstName} ${c.lastName}`}
                subtitle={L(teams.data?.find((x) => x.id === c.teamId)?.name)}
                onPress={() => openPlayer(c.id)}
              />
            </View>
          ))}
        </Card>
      ) : null}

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
              right={l === lang ? <Ionicons name="checkmark" size={22} color={colors.accentText} accessibilityLabel="selected" /> : undefined}
            />
          </View>
        ))}
      </Card>

      <Card>
        <Row title={t('me.notificationSettings')} right={<Chip label={t('common.comingSoon')} />} chevron={false} />
        <Divider />
        {supabase ? (
          <>
            <Row title={t('me.signOut')} onPress={() => supabase!.auth.signOut()} chevron={false} />
            <Divider />
          </>
        ) : null}
        <Row
          title={t('me.deleteAccount')}
          onPress={deleteAccount}
          chevron={false}
          left={<Ionicons name="trash-outline" size={20} color={colors.danger} />}
        />
      </Card>

      <T variant="caption" style={{ textAlign: 'center' }}>{t('me.version', { version: Constants.expoConfig?.version ?? '' })}</T>
    </Screen>
  );
}
