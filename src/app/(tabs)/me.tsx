import Constants from 'expo-constants';
import { router } from 'expo-router';

import { ClubCircle } from '@/components/club-mark';
import { MyPlayersCard } from '@/components/my-players-card';
import { Avatar, Card, Row, Screen, Segmented, SectionHeader, T } from '@/components/ui';
import { useChildRequests, useClubAction, useMe, useTeamJoins, useTeams } from '@/data/queries';
import { LANGS, type Lang } from '@/data/types';
import { LANGUAGE_NAMES, setLanguage } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { useAuth } from '@/lib/auth';
import { logoInitial } from '@/lib/club-logo-initial';
import { useClubs } from '@/lib/clubs';
import { accountErrorKey } from '@/lib/children';
import { confirmAction, showError } from '@/lib/confirm';
import { roleKey } from '@/lib/roles';
import { useTheme, type ThemePreference } from '@/theme/ThemeProvider';

/** 「我」：我的俱樂部、我的球員、外觀、語言、帳號；俱樂部與帳號各一格，細項在點進去的頁面。 */
export default function MeScreen() {
  const { preference, setPreference } = useTheme();
  const { t, t2, lang } = useLang();
  const { session, profile } = useAuth();
  const { current } = useClubs();
  const me = useMe();
  const teams = useTeams();
  const name = profile?.display_name ?? me.data?.displayName ?? '';
  const requests = useChildRequests();
  const joins = useTeamJoins();
  const unlink = useClubAction((repo, playerId: string) => repo.unlinkMe(playerId));
  const cancelReq = useClubAction((repo, id: string) => repo.cancelChildLink(id));

  const tryIt = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = accountErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };
  const askUnlink = async (playerName: string, playerId: string) => {
    if (await confirmAction(t('addChild.unlinkTitle', { name: playerName }), t('addChild.unlinkBody'), t('addChild.unlink'), t('common.cancel'))) {
      await tryIt(() => unlink.mutateAsync(playerId));
    }
  };
  return (
    <Screen>
      <Card>
        <SectionHeader title={t2('me.myClubs')} />
        {current ? (
          <Row
            left={<ClubCircle name={current.name} url={current.logoUrl} size={48} rowSize={32} />}
            title={current.name}
            subtitle={t2(roleKey(current.role))}
            onPress={() => router.push('/my-clubs')}
          />
        ) : null}
      </Card>

      <MyPlayersCard
        me={me.data}
        requests={requests.data}
        joins={joins.data}
        teamName={(id) => teams.data?.find((x) => x.id === id)?.name}
        onUnlink={(p) => askUnlink(`${p.firstName} ${p.lastName}`.trim(), p.id)}
        onCancel={(id) => tryIt(() => cancelReq.mutateAsync(id))}
        busy={unlink.isPending}
      />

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
        <Segmented<Lang> options={LANGS.map((l) => ({ key: l, label: LANGUAGE_NAMES[l] }))} value={lang} onChange={setLanguage} />
      </Card>

      <Card>
        <SectionHeader title={t2('me.account')} />
        <Row
          left={<Avatar url={null} text={logoInitial(name || '?')} />}
          title={name || '—'}
          subtitle={session?.user.email}
          onPress={() => router.push('/account')}
        />
      </Card>

      <T variant="caption" style={{ textAlign: 'center' }}>{t('me.version', { version: Constants.expoConfig?.version ?? '' })}</T>
    </Screen>
  );
}
