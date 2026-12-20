import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConfirmButton } from '@/components/confirm-button';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Pill, Row, Screen, Section, Segmented } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { formatEventTime, loadAttendance, loadEvent, loadMyPlayers, playersInEvent, rpc, teamNames, type AttendanceRow, type Rsvp } from '@/lib/events';
import { canCoach } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { byNumber, loadRoster, type RosterPlayer } from '@/lib/teams';
import { useLoad } from '@/lib/use-load';

// 活動頁：資訊、我的出席回覆（自己或小孩）、出席名單；教練可以點名、編輯、取消、刪除
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const { current } = useClubs();
  const coach = canCoach(current?.role);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [roll, setRoll] = useState<Set<string> | null>(null);

  const { data, error: loadError, reload } = useLoad(async () => {
    const event = await loadEvent(id);
    const [mine, att, rosters] = await Promise.all([
      session ? loadMyPlayers(session.user.id) : Promise.resolve([]),
      loadAttendance([id]),
      Promise.all(event.event_teams.map((x) => loadRoster(x.team_id))),
    ]);
    // 名單：目前的球隊名單，加上已點名但之後離隊的人
    const roster = new Map<string, RosterPlayer>();
    rosters.flat().forEach((p) => roster.set(p.id, p));
    const missing = att.filter((a) => !roster.has(a.player_id)).map((a) => a.player_id);
    if (missing.length) {
      const { data: rows } = await supabase.from('players').select('id, first_name, last_name').in('id', missing);
      (rows ?? []).forEach((p) => roster.set(p.id, { id: p.id, name: `${p.first_name} ${p.last_name}`.trim(), number: null, positions: [] }));
    }
    return { event, mine: playersInEvent(event, mine), att, roster: [...roster.values()].sort(byNumber) };
  }, [id, session?.user.id]);

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <Screen>
        <ErrorText message={loadError} />
      </Screen>
    );
  }
  const { event: e, att, roster } = data;
  const of = (pid: string) => att.find((a) => a.player_id === pid);
  const counts = {
    yes: roster.filter((p) => of(p.id)?.rsvp === 'yes').length,
    no: roster.filter((p) => of(p.id)?.rsvp === 'no').length,
    none: roster.filter((p) => !of(p.id)?.rsvp).length,
  };
  const present = roster.filter((p) => of(p.id)?.checked_in).length;

  function startRoll() {
    // 已點過名就帶入上次結果，否則先勾回覆「出席」的人
    setRoll(new Set(roster.filter((p) => (e.roll_taken_at ? of(p.id)?.checked_in : of(p.id)?.rsvp === 'yes')).map((p) => p.id)));
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t(`calendar.kind.${e.kind}`) }} />
      <ErrorText message={error ?? loadError} />
      <Card>
        {e.cancelled_at ? <Pill label={t('calendar.cancelled')} tone="accent" /> : null}
        <ThemedText type="subtitle" style={e.cancelled_at ? { textDecorationLine: 'line-through' } : undefined}>
          {e.title}
        </ThemedText>
        <Info icon="time-outline" text={formatEventTime(e, locale)} />
        {e.venue ? <Info icon="location-outline" text={e.venue.name} /> : null}
        {e.event_teams.length ? <Info icon="people-outline" text={teamNames(e)} /> : null}
        {e.notes ? <ThemedText>{e.notes}</ThemedText> : null}
      </Card>

      {e.game ? (
        <Card>
          <Row>
            <Pill label={e.game.kind === 'official' ? t('games.official') : t('games.friendly')} tone={e.game.kind === 'official' ? 'brand' : 'neutral'} />
            {e.game.competition ? <ThemedText type="small" themeColor="textSecondary">{e.game.competition}</ThemedText> : null}
          </Row>
          <ThemedText type="smallBold">
            {t('games.vs', { away: e.game.away?.name ?? '?', home: e.game.home?.name ?? '?' })}
            {e.game.home_score !== null && e.game.away_score !== null ? `  ${e.game.away_score}–${e.game.home_score}` : ''}
          </ThemedText>
          <Button compact icon="baseball-outline" label={t('games.openGame')} onPress={() => router.push({ pathname: '/game/[id]', params: { id: e.game!.id } })} />
        </Card>
      ) : null}

      {data.mine.length && !e.cancelled_at ? (
        <Section title={t('event.myReply')}>
          {data.mine.map((p) => (
            <ReplyCard
              key={p.id}
              name={p.name}
              row={of(p.id)}
              busy={busy === `rsvp-${p.id}`}
              onReply={(rsvp, reason) => run(`rsvp-${p.id}`, () => rpc('set_rsvp', { p_event_id: id, p_player_id: p.id, p_rsvp: rsvp, p_reason: reason }))}
            />
          ))}
        </Section>
      ) : null}

      <Section
        title={t('event.attendance')}
        action={
          coach && !roll && roster.length && !e.cancelled_at ? <Button compact icon="checkbox-outline" label={t('event.takeRoll')} onPress={startRoll} /> : undefined
        }>
        <View style={styles.pills}>
          <Pill label={t('event.countYes', { n: counts.yes })} tone="success" />
          <Pill label={t('event.countNo', { n: counts.no })} />
          <Pill label={t('event.countNone', { n: counts.none })} tone="warning" />
          {e.roll_taken_at ? <Pill label={t('event.countPresent', { n: present, total: roster.length })} tone="lamp" /> : null}
        </View>
        {roll ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('event.rollHint')}
          </ThemedText>
        ) : null}
        {roster.map((p) => (
          <PlayerRow
            key={p.id}
            p={p}
            a={of(p.id)}
            showReason={coach}
            rolled={!!e.roll_taken_at}
            checked={roll ? roll.has(p.id) : null}
            onToggle={() => {
              const next = new Set(roll);
              if (next.has(p.id)) next.delete(p.id);
              else next.add(p.id);
              setRoll(next);
            }}
          />
        ))}
        {roll ? (
          <Row>
            <View style={{ flex: 1 }}>
              <Button variant="secondary" label={t('common.cancel')} onPress={() => setRoll(null)} />
            </View>
            <View style={{ flex: 2 }}>
              <Button
                icon="checkmark"
                label={t('event.saveRoll', { n: roll.size })}
                busy={busy === 'roll'}
                onPress={() => run('roll', () => rpc('save_roll', { p_event_id: id, p_present: [...roll] })).then((ok) => ok && setRoll(null))}
              />
            </View>
          </Row>
        ) : null}
      </Section>

      {coach ? (
        <Section title={t('event.manage')}>
          <Button variant="secondary" icon="create-outline" label={t('calendar.editEvent')} onPress={() => router.push({ pathname: '/event/edit', params: { id } })} />
          <Button
            variant="secondary"
            icon={e.cancelled_at ? 'refresh' : 'close-circle-outline'}
            label={e.cancelled_at ? t('event.restore') : t('event.cancelEvent')}
            busy={busy === 'cancel'}
            onPress={() => run('cancel', () => rpc('set_event_cancelled', { p_event_id: id, p_cancelled: !e.cancelled_at }))}
          />
          <ConfirmButton
            label={t('event.delete')}
            busy={busy === 'delete'}
            onConfirm={() =>
              run('delete', async () => {
                const { error: err } = await supabase.from('events').delete().eq('id', id);
                if (err) throw new Error(err.message);
              }).then((ok) => ok && router.back())
            }
          />
        </Section>
      ) : null}
    </Screen>
  );
}

function Info({ icon, text }: { icon: 'time-outline' | 'location-outline' | 'people-outline'; text: string }) {
  const theme = useTheme();
  return (
    <Row gap={8}>
      <Ionicons name={icon} size={18} color={theme.textSecondary} />
      <ThemedText style={{ flex: 1 }}>{text}</ThemedText>
    </Row>
  );
}

// 出席／請假：按「出席」直接送出；按「請假」再填原因（可空白）送出
function ReplyCard({ name, row, busy, onReply }: { name: string; row?: AttendanceRow; busy: boolean; onReply: (r: Rsvp, reason: string | null) => Promise<boolean> }) {
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  const [reason, setReason] = useState(row?.reason ?? '');
  const value = leaving ? 'no' : (row?.rsvp ?? null);
  return (
    <Card>
      {name ? <ThemedText type="smallBold">{name}</ThemedText> : null}
      <Segmented
        options={[
          { value: 'yes', label: t('event.yes') },
          { value: 'no', label: t('event.no') },
        ]}
        value={value === 'maybe' ? null : value}
        onChange={(v) => {
          if (v === 'yes') {
            setLeaving(false);
            onReply('yes', null);
          } else setLeaving(true);
        }}
      />
      {leaving ? (
        <>
          <Field label={t('event.reason')} value={reason} onChangeText={setReason} maxLength={200} placeholder={t('event.reasonPlaceholder')} />
          <Button label={t('event.sendLeave')} busy={busy} onPress={() => onReply('no', reason).then((ok) => ok && setLeaving(false))} />
        </>
      ) : row?.rsvp === 'no' && row.reason ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('event.yourReason', { reason: row.reason })}
        </ThemedText>
      ) : null}
      {!row?.rsvp && !leaving ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('event.pleaseReply')}
        </ThemedText>
      ) : null}
    </Card>
  );
}

function PlayerRow({
  p,
  a,
  showReason,
  rolled,
  checked,
  onToggle,
}: {
  p: RosterPlayer;
  a?: AttendanceRow;
  showReason: boolean;
  rolled: boolean;
  checked: boolean | null;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const reply = a?.rsvp === 'yes' ? <Pill label={t('event.yes')} tone="success" /> : a?.rsvp === 'no' ? <Pill label={t('event.no')} /> : <Pill label={t('event.noReply')} tone="warning" />;
  return (
    <Pressable
      disabled={checked === null}
      accessibilityRole={checked === null ? undefined : 'checkbox'}
      accessibilityState={checked === null ? undefined : { checked }}
      onPress={onToggle}
      style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: checked ? theme.brand : theme.border }]}>
      {checked !== null ? (
        <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={checked ? theme.success : theme.textSecondary} />
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type="smallBold">{p.number ? `#${p.number} ${p.name}` : p.name}</ThemedText>
        {showReason && a?.rsvp === 'no' && a.reason ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {a.reason}
          </ThemedText>
        ) : null}
      </View>
      {reply}
      {checked === null && rolled ? (
        <Ionicons name={a?.checked_in ? 'checkmark-circle' : 'close-circle-outline'} size={20} color={a?.checked_in ? theme.success : theme.textSecondary} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.md, borderWidth: Line },
});
