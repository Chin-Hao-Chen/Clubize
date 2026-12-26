import { router } from 'expo-router';
import { View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { Avatar, Button, Card, Chip, Divider, Row, SectionHeader, T } from '@/components/ui';
import { usePlayer } from '@/data/queries';
import { myPlayers, type ChildRequest, type LinkRelation, type MyContext, type Player, type TeamJoin } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { canAddSelf } from '@/lib/children';
import { logoInitial } from '@/lib/club-logo-initial';
import { canCoach } from '@/lib/roles';

/** 「我的球員」：我自己和小孩、等待核准的請求，以及「球員本人」「新增小孩」兩個按鈕。 */
export function MyPlayersCard({ me, requests, joins, teamName, onUnlink, onCancel, busy }: {
  me: MyContext | undefined;
  requests: ChildRequest[] | undefined;
  joins: TeamJoin[] | undefined;
  teamName: (teamId: string) => string | undefined;
  onUnlink: (player: Player) => void;
  onCancel: (requestId: string) => void;
  busy?: boolean;
}) {
  const { t } = useLang();
  const players = me ? myPlayers(me) : [];
  const own = new Set(me?.ownPlayers.map((p) => p.id));
  const pending = (requests ?? []).filter((r) => r.status === 'pending' && r.requestedBy === me?.userId);
  const subtitle = (p: Player) => {
    const waiting = (joins ?? []).filter((j) => j.status === 'pending' && j.playerId === p.id).map((j) => teamName(j.teamId)).filter(Boolean);
    const parts = [p.teamIds.map(teamName).filter(Boolean).join('、'), waiting.length ? t('join.pendingTeams', { teams: waiting.join('、') }) : ''].filter(Boolean);
    return parts.join(' · ') || t('join.noTeamHint');
  };
  return (
    <Card>
      <SectionHeader title={t('me.children')} />
      {me && !players.length && !canCoach(me.role) ? <T variant="small">{t('join.seasonHint')}</T> : null}
      {players.map((p, i) => (
        <View key={p.id}>
          {i > 0 ? <Divider /> : null}
          <Row
            left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
            title={`${p.firstName} ${p.lastName}`.trim()}
            subtitle={subtitle(p)}
            right={<RelationChip relation={own.has(p.id) ? 'self' : 'guardian'} />}
            onPress={() => openPlayer(p.id)}
          />
          <Button label={t('addChild.unlink')} variant="secondary" icon="unlink-outline" onPress={() => onUnlink(p)} disabled={busy} />
        </View>
      ))}
      {pending.map((r) => (
        <PendingRequest key={r.id} req={r} teamName={r.teamId ? teamName(r.teamId) : undefined} onCancel={() => onCancel(r.id)} />
      ))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {canAddSelf(me, requests) ? (
          <View style={{ flexGrow: 1, flexBasis: 140 }}>
            <Button label={t('addChild.selfTitle')} variant="secondary" icon="person-outline" onPress={() => router.push({ pathname: '/add-child', params: { as: 'self' } })} />
          </View>
        ) : null}
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Button label={t('addChild.title')} variant="secondary" icon="person-add-outline" onPress={() => router.push('/add-child')} />
        </View>
      </View>
    </Card>
  );
}

function RelationChip({ relation }: { relation: LinkRelation }) {
  const { t } = useLang();
  return relation === 'self' ? <Chip label={t('addChild.self')} tone="ok" /> : <Chip label={t('addChild.child')} tone="orange" />;
}

/** 我送出、還在等教練核准的請求。 */
function PendingRequest({ req, teamName, onCancel }: { req: ChildRequest; teamName: string | undefined; onCancel: () => void }) {
  const { t } = useLang();
  const player = usePlayer(req.playerId ?? '');
  const name = req.playerId
    ? player.data ? `${player.data.firstName} ${player.data.lastName}`.trim() : '…'
    : `${req.firstName ?? ''} ${req.lastName ?? ''}`.trim();
  return (
    <View style={{ gap: 6 }}>
      <Divider />
      <Row
        left={<Avatar url={null} text={logoInitial(name || '?')} />}
        title={name}
        subtitle={[t('addChild.waiting'), teamName].filter(Boolean).join(' · ')}
        right={<RelationChip relation={req.relation} />}
      />
      <Button label={t('addChild.cancel')} variant="secondary" onPress={onCancel} />
    </View>
  );
}
