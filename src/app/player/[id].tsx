import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Card, Chip, Empty, ErrorView, Loading, Screen, Segmented, T } from '@/components/ui';
import { useMe, usePermissions, usePhotoActions, usePlayer, usePlayerStats, useTeam } from '@/data/queries';
import type { BattingLine, PitchingLine, Player, SeasonStats } from '@/data/types';
import { confirmAction, showError } from '@/lib/confirm';
import { pickAvatar } from '@/lib/images';
import { useLang } from '@/i18n/useLang';
import { currentSeason } from '@/lib/dates';
import {
  battingAverage,
  careerTotals,
  era,
  formatFixed,
  formatRate,
  inningsPitched,
  onBasePct,
  ops,
  whip,
} from '@/lib/stats';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L } = useLang();
  const player = usePlayer(id);
  const stats = usePlayerStats(id);
  const team = useTeam(player.data?.teamId ?? '');
  const [tab, setTab] = useState<'season' | 'career'>('season');

  if (player.isLoading || stats.isLoading) return <Loading />;
  if (player.error) return <ErrorView error={player.error} onRetry={player.refetch} />;
  const p = player.data!;
  const seasons = stats.data ?? [];
  const thisSeason = currentSeason();
  const season = seasons.find((s) => s.season === thisSeason);
  const career = careerTotals(seasons);

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Avatar url={p.photoUrl} text={p.jerseyNumber ? `#${p.jerseyNumber}` : '–'} size={72} />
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
      </Card>

      <PhotoPanel player={p} />

      <Segmented
        options={[
          { key: 'season', label: t('player.season', { year: thisSeason }) },
          { key: 'career', label: t('player.career') },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'season' ? (
        season ? (
          <>
            {season.batting ? <BattingTiles b={season.batting} /> : null}
            {season.pitching ? <PitchingTiles p={season.pitching} /> : null}
          </>
        ) : (
          <Card><Empty text={t('player.noStats')} /></Card>
        )
      ) : seasons.length ? (
        <>
          {career.batting ? <BattingTable seasons={seasons} total={career.batting} /> : null}
          {career.pitching ? <PitchingTable seasons={seasons} total={career.pitching} /> : null}
        </>
      ) : (
        <Card><Empty text={t('player.noStats')} /></Card>
      )}

      <T variant="caption">{t('player.statsNote')}</T>
      <T variant="caption">{t('player.privacy')}</T>
    </Screen>
  );
}

function Tiles({ title, items }: { title: string; items: [string, string][] }) {
  const { colors } = useTheme();
  return (
    <Card>
      <T variant="heading">{title}</T>
      <View style={styles.tiles}>
        {items.map(([label, value]) => (
          <View key={label} style={[styles.tile, { backgroundColor: colors.line2 }]}>
            <T variant="title">{value}</T>
            <T variant="caption">{label}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function BattingTiles({ b }: { b: BattingLine }) {
  const { t } = useLang();
  return (
    <Tiles
      title={t('player.batting')}
      items={[
        [t('stats.avg'), formatRate(battingAverage(b))],
        [t('stats.obp'), formatRate(onBasePct(b))],
        [t('stats.ops'), formatRate(ops(b))],
        [t('stats.g'), String(b.g)],
        [t('stats.h'), String(b.h)],
        [t('stats.hr'), String(b.hr)],
        [t('stats.rbi'), String(b.rbi)],
        [t('stats.sb'), String(b.sb)],
      ]}
    />
  );
}

function PitchingTiles({ p }: { p: PitchingLine }) {
  const { t } = useLang();
  return (
    <Tiles
      title={t('player.pitching')}
      items={[
        [t('stats.era'), formatFixed(era(p))],
        [t('stats.whip'), formatFixed(whip(p))],
        [t('stats.ip'), inningsPitched(p.outs)],
        [t('stats.wl'), `${p.w}–${p.l}`],
        [t('stats.k'), String(p.so)],
        [t('stats.g'), String(p.g)],
      ]}
    />
  );
}

/** Horizontally scrollable stat table: one row per season plus a bold total row. */
function StatTable({ title, columns, rows }: { title: string; columns: string[]; rows: { key: string; cells: string[]; bold?: boolean }[] }) {
  const { colors } = useTheme();
  const cell = (text: string, i: number, bold?: boolean, header?: boolean) => (
    <Text
      key={i}
      style={[
        styles.cell,
        i === 0 && styles.firstCell,
        { color: header ? colors.muted : colors.ink, fontWeight: bold || header ? '700' : '400' },
      ]}>
      {text}
    </Text>
  );
  return (
    <Card>
      <T variant="heading">{title}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={[styles.tr, { borderBottomColor: colors.line }]}>{columns.map((c, i) => cell(c, i, false, true))}</View>
          {rows.map((r) => (
            <View key={r.key} style={[styles.tr, { borderBottomColor: colors.line2 }]}>
              {r.cells.map((c, i) => cell(c, i, r.bold))}
            </View>
          ))}
        </View>
      </ScrollView>
    </Card>
  );
}

function BattingTable({ seasons, total }: { seasons: SeasonStats[]; total: BattingLine }) {
  const { t } = useLang();
  // Seven columns fit a phone width; AB, SB and OPS are on the season tiles.
  const line = (b: BattingLine) => [b.g, b.h, b.hr, b.rbi].map(String).concat(formatRate(battingAverage(b)), formatRate(onBasePct(b)));
  return (
    <StatTable
      title={t('player.batting')}
      columns={[t('player.seasonCol'), t('stats.g'), t('stats.h'), t('stats.hr'), t('stats.rbi'), t('stats.avg'), t('stats.obp')]}
      rows={[
        ...seasons.filter((s) => s.batting).map((s) => ({ key: String(s.season), cells: [String(s.season), ...line(s.batting!)] })),
        { key: 'total', cells: [t('player.total'), ...line(total)], bold: true },
      ]}
    />
  );
}

function PitchingTable({ seasons, total }: { seasons: SeasonStats[]; total: PitchingLine }) {
  const { t } = useLang();
  const line = (p: PitchingLine) => [String(p.g), inningsPitched(p.outs), `${p.w}–${p.l}`, String(p.so), formatFixed(era(p)), formatFixed(whip(p))];
  return (
    <StatTable
      title={t('player.pitching')}
      columns={[t('player.seasonCol'), t('stats.g'), t('stats.ip'), t('stats.wl'), t('stats.k'), t('stats.era'), t('stats.whip')]}
      rows={[
        ...seasons.filter((s) => s.pitching).map((s) => ({ key: String(s.season), cells: [String(s.season), ...line(s.pitching!)] })),
        { key: 'total', cells: [t('player.total'), ...line(total)], bold: true },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: '23%', flexGrow: 1, borderRadius: radius.md, padding: space.sm, alignItems: 'center', gap: 2 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { width: 44, paddingVertical: 8, textAlign: 'right', fontSize: 14, fontVariant: ['tabular-nums'] },
  firstCell: { width: 58, textAlign: 'left' },
});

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
