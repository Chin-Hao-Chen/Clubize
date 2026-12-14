import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Button, Card, Chip, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useMe, usePermissions, usePhotoActions, usePlayer, useTeam } from '@/data/queries';
import type { Player } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { pickAvatar } from '@/lib/images';
import { avatarText } from '@/sports';
import { BaseballPlayerStats } from '@/sports/baseball/BaseballPlayerStats';
import { JudoPlayerSections } from '@/sports/judo/JudoPlayerSections';

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L } = useLang();
  const player = usePlayer(id);
  const perms = usePermissions();
  const team = useTeam(player.data?.teamId ?? '');

  if (player.isLoading || (player.data && team.isLoading)) return <Loading />;
  if (player.error) return <ErrorView error={player.error} onRetry={player.refetch} />;
  const p = player.data!;
  const sport = team.data?.sport ?? 'baseball';

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Avatar url={p.photoUrl} text={avatarText(sport, p, '#')} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="title">{`${p.firstName} ${p.lastName}`}</T>
            <T variant="small">
              {[team.data ? L(team.data.name) : null, p.position ? t(`positions.${p.position}`) : null].filter(Boolean).join(' · ')}
            </T>
            {p.bats && p.throws ? (
              <T variant="small">{t('player.batsThrows', { bats: t(`hand.${p.bats}`), throws: t(`hand.${p.throws}`) })}</T>
            ) : null}
            {p.joinedYear ? <T variant="caption">{t('player.since', { year: p.joinedYear })}</T> : null}
          </View>
        </View>
        {perms.canEditTeam(p.teamId) ? (
          <Button
            label={t('playerEdit.edit', { context: sport === 'baseball' ? undefined : sport })}
            icon="create-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/player/edit', params: { id: p.id } })}
          />
        ) : null}
      </Card>

      <PhotoPanel player={p} />

      {sport === 'judo' ? <JudoPlayerSections player={p} /> : <BaseballPlayerStats playerId={p.id} />}

      <T variant="caption">{t('player.privacy', { context: sport === 'baseball' ? undefined : sport })}</T>
    </Screen>
  );
}

/**
 * Coaches add or change the player's photo. For minors a parent has to agree before it is
 * shown (Swiss rules); parents decide here, and can remove it again at any time.
 */
function PhotoPanel({ player: p }: { player: Player }) {
  const { t } = useLang();
  const me = useMe();
  const perms = usePermissions();
  const photo = usePhotoActions();
  const isStaff = perms.canEditTeam(p.teamId);
  const decides = !!me.data && (me.data.children.some((c) => c.id === p.id) || me.data.ownPlayerIds.includes(p.id));
  if (!isStaff && !decides) return null;
  const name = p.firstName;
  const run = (v: Parameters<typeof photo.mutate>[0]) => photo.mutate(v, { onError: (e) => showError(t('common.error'), e.message) });

  const upload = async () => {
    try {
      const uri = await pickAvatar();
      if (uri) run({ kind: 'set', playerId: p.id, uri });
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };
  const remove = async () => {
    if (await confirmAction(t('profilePhoto.removeTitle'), t('profilePhoto.removeBody', { name }), t('profilePhoto.remove'), t('common.cancel'))) {
      run({ kind: 'remove', playerId: p.id });
    }
  };

  const pending = p.photoStatus === 'pending' && !!p.photoPath;
  return (
    <Card>
      <T variant="smallStrong">{t('profilePhoto.title')}</T>
      {pending && decides ? (
        <>
          <T>{t('profilePhoto.askParent', { name })}</T>
          <T variant="caption">{t('profilePhoto.askParentHint')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={t('profilePhoto.decline')} variant="secondary" onPress={() => run({ kind: 'decide', playerId: p.id, approve: false })} disabled={photo.isPending} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('profilePhoto.agree')} icon="checkmark" onPress={() => run({ kind: 'decide', playerId: p.id, approve: true })} disabled={photo.isPending} />
            </View>
          </View>
        </>
      ) : pending ? (
        <Chip label={t('profilePhoto.waiting')} tone="warn" />
      ) : p.photoStatus === 'approved' && p.photoPath ? (
        <Chip label={t('profilePhoto.shown')} tone="ok" />
      ) : p.photoStatus === 'declined' && isStaff ? (
        <Chip label={t('profilePhoto.declined')} tone="neutral" />
      ) : null}
      {isStaff ? (
        <>
          <Button
            label={photo.isPending ? t('photo.uploading') : p.photoPath ? t('profilePhoto.change') : t('profilePhoto.add')}
            icon="camera-outline"
            variant="secondary"
            onPress={upload}
            disabled={photo.isPending}
          />
          <T variant="caption">{t('profilePhoto.coachHint')}</T>
        </>
      ) : null}
      {p.photoPath && (isStaff || (decides && !pending)) ? (
        <Button label={t('profilePhoto.remove')} icon="trash-outline" variant="secondary" onPress={remove} disabled={photo.isPending} />
      ) : null}
    </Card>
  );
}
