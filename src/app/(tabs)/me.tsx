import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Alert, Platform, View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { PushSetting } from '@/components/PushSetting';
import { Avatar, Button, Card, Chip, Divider, Row, Screen, Segmented, SectionHeader, T } from '@/components/ui';
import { useDataActions, useRepo } from '@/data/DataProvider';
import { useChildRequestActions, useJoinRequests, useMe, useMyChildRequests, usePermissions, usePhotoActions, useTeams } from '@/data/queries';
import { LANGS, type Lang } from '@/data/types';
import { LANGUAGE_NAMES, setLanguage } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { avatarText } from '@/sports';
import { useClubSport } from '@/sports/SportContext';
import { confirmAction, showError } from '@/lib/confirm';
import { pickAvatar } from '@/lib/images';
import { signOut } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { useTheme, type ThemePreference } from '@/theme/ThemeProvider';

/** Me is where signed-in users change language and appearance (the welcome screen also has a language picker). */
export default function MeScreen() {
  const repo = useRepo();
  const { colors, preference, setPreference } = useTheme();
  const { t, L, lang } = useLang();
  const me = useMe();
  const teams = useTeams();
  const perms = usePermissions();
  const requests = useJoinRequests(perms.canApprove);
  const { leaveGuest } = useDataActions();
  const access = me.data?.access;
  const sport = useClubSport();
  const childRequests = useMyChildRequests(access === 'member');
  const { cancel } = useChildRequestActions();

  const cancelChildRequest = async (id: string, name: string) => {
    if (!(await confirmAction(t('addChild.cancelTitle'), t('addChild.cancelBody', { name }), t('addChild.cancelConfirm'), t('common.cancel')))) return;
    cancel.mutate(id, { onError: (e) => showError(t('common.error'), e.message) });
  };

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
          {me.data?.avatarUrl ? (
            <Avatar url={me.data.avatarUrl} text="" size={56} />
          ) : (
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="person" size={28} color={colors.muted} />
            </View>
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{access === 'guest' ? t('me.guest') : me.data?.displayName || '—'}</T>
            {me.data?.isClubAdmin ? <Chip label={t('me.clubAdmin')} tone="purple" /> : null}
            {staffTeams.length ? <Chip label={t('me.coachOf', { teams: staffTeams.join(', ') })} tone="blue" /> : null}
            {me.data?.children.length ? (
              <Chip label={t('me.parentOf', { names: me.data.children.map((c) => c.firstName).join(', ') })} tone="orange" />
            ) : null}
            {me.data?.ownPlayerIds.length ? <Chip label={t('members.player')} tone="ok" /> : null}
            {access === 'fan' ? <Chip label={t('roles.fan')} tone="orange" /> : null}
          </View>
        </View>
        {perms.canCreate ? <OwnPhoto hasPhoto={!!me.data?.avatarUrl} /> : null}
      </Card>

      {access === 'guest' ? (
        <Card>
          <T variant="small">{t('me.guestBody')}</T>
          <Row title={t('me.signInOrCreate')} onPress={leaveGuest} left={<Ionicons name="log-in-outline" size={20} color={colors.accentText} />} />
        </Card>
      ) : null}

      {access === 'fan' || perms.canApprove ? (
        <Card>
          {access === 'fan' ? (
            <Row title={t('home.joinButton')} subtitle={t('home.joinFan')} onPress={() => router.push('/join')} left={<Ionicons name="person-add-outline" size={20} color={colors.accentText} />} />
          ) : null}
          {perms.isClubAdmin ? (
            <Row
              title={t('members.title')}
              subtitle={t('members.rowHint')}
              onPress={() => router.push('/members')}
              left={<Ionicons name="people-outline" size={20} color={colors.accentText} />}
            />
          ) : null}
          {perms.canApprove ? (
            <Row
              title={t('approvals.title')}
              onPress={() => router.push('/approvals')}
              left={<Ionicons name="person-add-outline" size={20} color={colors.accentText} />}
              right={requests.data?.length ? <Chip label={String(requests.data.length)} tone="orange" /> : undefined}
            />
          ) : null}
        </Card>
      ) : null}

      {access === 'member' ? (
        <Card>
          {me.data?.children.length || childRequests.data?.length ? <SectionHeader title={t('me.children')} /> : null}
          {me.data?.children.map((c) => (
            <View key={c.id}>
              <Row
                left={<Avatar url={c.photoStatus === 'approved' ? c.photoUrl : null} text={avatarText(sport, c)} />}
                title={`${c.firstName} ${c.lastName}`}
                subtitle={L(teams.data?.find((x) => x.id === c.teamId)?.name)}
                onPress={() => openPlayer(c.id)}
              />
              <Divider />
            </View>
          ))}
          {childRequests.data?.map((r) => {
            const name = `${r.childFirstName ?? ''} ${r.childLastName ?? ''}`.trim();
            return (
              <View key={r.id}>
                <Row
                  left={<Ionicons name="hourglass-outline" size={20} color={colors.muted} />}
                  title={name}
                  subtitle={`${L(teams.data?.find((x) => x.id === r.teamId)?.name)} · ${t('addChild.waiting')}`}
                  onPress={() => cancelChildRequest(r.id, name)}
                  chevron={false}
                  right={<Chip label={t('addChild.pending')} tone="orange" />}
                />
                <Divider />
              </View>
            );
          })}
          <Row
            title={me.data?.children.length ? t('addChild.addAnother') : t('addChild.title')}
            subtitle={t('addChild.rowHint')}
            onPress={() => router.push('/add-child')}
            left={<Ionicons name="person-add-outline" size={20} color={colors.accentText} />}
          />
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
        <Row title={t('privacy.title')} onPress={() => router.push('/privacy')} left={<Ionicons name="shield-checkmark-outline" size={20} color={colors.accentText} />} />
        {access === 'guest' ? null : (
          <>
            <Divider />
            <PushSetting />
          </>
        )}
      </Card>

      {access === 'guest' ? null : (
      <Card>
        {supabase ? (
          <>
            <Row title={t('me.signOut')} onPress={signOut} chevron={false} />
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
      )}

      <T variant="caption" style={{ textAlign: 'center' }}>{t('me.version', { version: Constants.expoConfig?.version ?? '' })}</T>
    </Screen>
  );
}

/** Coaches and staff add their own photo; members of their club see it. */
function OwnPhoto({ hasPhoto }: { hasPhoto: boolean }) {
  const { t } = useLang();
  const photo = usePhotoActions();
  const change = async () => {
    try {
      const uri = await pickAvatar();
      if (uri) photo.mutate({ kind: 'mine', uri }, { onError: (e) => showError(t('common.error'), e.message) });
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Button
          label={photo.isPending ? t('photo.uploading') : hasPhoto ? t('profilePhoto.changeMine') : t('profilePhoto.addMine')}
          icon="camera-outline"
          variant="secondary"
          onPress={change}
          disabled={photo.isPending}
        />
      </View>
      {hasPhoto ? (
        <View style={{ flex: 1 }}>
          <Button label={t('profilePhoto.remove')} variant="secondary" onPress={() => photo.mutate({ kind: 'mine', uri: null })} disabled={photo.isPending} />
        </View>
      ) : null}
    </View>
  );
}
