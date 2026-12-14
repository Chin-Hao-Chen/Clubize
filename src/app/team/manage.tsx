import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Checkbox } from '@/components/form';
import { Badge, Button, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useClub, usePermissions, useTeamAdmin, useTeams } from '@/data/queries';
import { SPORTS, type SportId } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';

/** Club admins: the club's sports and all its teams or groups, archived ones included. */
export default function ManageTeamsScreen() {
  const { t, L } = useLang();
  const perms = usePermissions();
  const club = useClub();
  const teams = useTeams({ includeArchived: true });
  const admin = useTeamAdmin();
  const { colors } = useTheme();
  /** Team ids in the order being set; null when not reordering. */
  const [order, setOrder] = useState<string[] | null>(null);

  if (perms.loading || club.isLoading || teams.isLoading) return <Loading />;
  if (!perms.isClubAdmin) return <Card><Empty text={t('teamAdmin.notAllowed')} /></Card>;
  if (club.error || teams.error) return <ErrorView error={club.error ?? teams.error} onRetry={() => { club.refetch(); teams.refetch(); }} />;

  const sports = club.data!.sports;
  const allActive = teams.data!.filter((x) => !x.archived);
  const byId = new Map(allActive.map((x) => [x.id, x]));
  const active = order ? order.map((id) => byId.get(id)!).filter(Boolean) : allActive;
  const archived = teams.data!.filter((x) => x.archived);
  const inUse = new Set(teams.data!.map((x) => x.sport));

  const toggleSport = (s: SportId) => {
    const next = sports.includes(s) ? sports.filter((x) => x !== s) : [...sports, s];
    if (!next.length) return;
    if (!next.includes(s) && inUse.has(s)) {
      showError(t('teamAdmin.sportInUseTitle'), t('teamAdmin.sportInUse', { sport: t(`sports.${s}`) }));
      return;
    }
    admin.mutate({ kind: 'sports', sports: next }, { onError: (e) => showError(t('common.error'), e.message) });
  };

  const startReorder = () => setOrder(allActive.map((x) => x.id));
  const finishReorder = () => {
    const ids = order!;
    const changed = ids.some((id, i) => allActive[i]?.id !== id);
    setOrder(null);
    if (changed) admin.mutate({ kind: 'order', teamIds: ids }, { onError: (e) => showError(t('common.error'), e.message) });
  };
  const move = (i: number, by: -1 | 1) =>
    setOrder((o) => {
      if (!o || i + by < 0 || i + by >= o.length) return o;
      const next = [...o];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  const arrow = (i: number, by: -1 | 1) => {
    const disabled = i + by < 0 || i + by >= active.length;
    return (
      <Pressable
        onPress={() => move(i, by)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(by < 0 ? 'teamAdmin.moveUp' : 'teamAdmin.moveDown')}
        hitSlop={6}
        style={({ pressed }) => ({ padding: 8, borderRadius: 8, opacity: disabled ? 0.25 : pressed ? 0.5 : 1 })}
      >
        <Ionicons name={by < 0 ? 'chevron-up' : 'chevron-down'} size={22} color={colors.accentText} />
      </Pressable>
    );
  };

  const row = (x: (typeof active)[number]) => (
    <Row
      key={x.id}
      left={<Badge text={x.abbr} />}
      title={L(x.name)}
      subtitle={[
        t('team.players', { count: x.playerCount }),
        sports.length > 1 ? t(`sports.${x.sport}`) : null,
        x.level ? t(`level.${x.level}`) : null,
        x.season ? t('teamAdmin.seasonShort', { year: x.season }) : null,
      ].filter(Boolean).join(' · ')}
      onPress={() => router.push({ pathname: '/team/edit', params: { id: x.id } })}
    />
  );

  return (
    <Screen>
      <Card>
        <T variant="heading">{t('teamAdmin.sports')}</T>
        {SPORTS.map((s) => (
          <Checkbox
            key={s}
            label={sports[0] === s ? t('teamAdmin.mainSport', { sport: t(`sports.${s}`) }) : t(`sports.${s}`)}
            value={sports.includes(s)}
            onChange={() => toggleSport(s)}
          />
        ))}
        <T variant="caption">{t('teamAdmin.sportsHint')}</T>
      </Card>

      <Card>
        <SectionHeader
          title={t('club.ourTeams')}
          actionLabel={order ? t('teamAdmin.reorderDone') : allActive.length > 1 ? t('teamAdmin.reorder') : undefined}
          onAction={order ? finishReorder : startReorder}
        />
        {order ? <T variant="caption">{t('teamAdmin.reorderHint')}</T> : null}
        {active.map((x, i) => (
          <View key={x.id}>
            {i > 0 ? <Divider /> : null}
            {order ? (
              <Row
                left={<Badge text={x.abbr} />}
                title={L(x.name)}
                right={<View style={{ flexDirection: 'row' }}>{arrow(i, -1)}{arrow(i, 1)}</View>}
              />
            ) : (
              row(x)
            )}
          </View>
        ))}
        {order ? null : <Button label={t('teamAdmin.add')} icon="add" onPress={() => router.push('/team/edit')} />}
      </Card>

      {archived.length ? (
        <Card>
          <SectionHeader title={t('teamAdmin.archived')} />
          {archived.map((x, i) => (
            <View key={x.id}>
              {i > 0 ? <Divider /> : null}
              {row(x)}
            </View>
          ))}
          <T variant="caption">{t('teamAdmin.archivedHint')}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
