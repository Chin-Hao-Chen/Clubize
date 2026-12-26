import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Button, Card, Row, SectionHeader, T } from '@/components/ui';
import { myPlayers, type MyContext, type TeamJoin } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { canCoach } from '@/lib/roles';

/** 球隊頁的「申請加入球隊」：我已連結、還不在這隊的球員；沒有連結球員時請他先連結。 */
export function JoinTeamCard({ teamId, me, joins, onRequest, onCancel, busy }: {
  teamId: string;
  me: MyContext;
  joins: TeamJoin[];
  onRequest: (playerId: string) => void;
  onCancel: (joinId: string) => void;
  busy?: boolean;
}) {
  const { t } = useLang();
  const mine = myPlayers(me);
  const outside = mine.filter((p) => !p.teamIds.includes(teamId));
  if (!outside.length && (mine.length || canCoach(me.role))) return null;
  return (
    <Card>
      <SectionHeader title={t('join.apply')} />
      {mine.length ? null : (
        <>
          <T variant="small">{t('join.linkFirst')}</T>
          <Button label={t('join.goLink')} variant="secondary" icon="person-outline" onPress={() => router.push('/me')} />
        </>
      )}
      {outside.map((p) => {
        const name = `${p.firstName} ${p.lastName}`.trim();
        const waiting = joins.find((j) => j.teamId === teamId && j.playerId === p.id && j.status === 'pending');
        return waiting ? (
          <View key={p.id} style={{ gap: 6 }}>
            <Row left={<Avatar url={null} text={logoInitial(p.firstName)} />} title={name} subtitle={t('join.waiting')} />
            <Button label={t('join.cancel')} variant="secondary" onPress={() => onCancel(waiting.id)} disabled={busy} />
          </View>
        ) : (
          <Button key={p.id} label={t('join.request', { name })} icon="paper-plane-outline" onPress={() => onRequest(p.id)} disabled={busy} />
        );
      })}
    </Card>
  );
}
