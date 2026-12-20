import { IconTile, ListItem, Pill } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatEventTime, KIND_ICON, playersInEvent, teamNames, type AttendanceRow, type EventRow, type MyPlayer } from '@/lib/events';

// 行事曆與首頁的活動列：類型圖示、標題、時間地點球隊、我的回覆狀態
export function EventItem({ e, mine, att, locale }: { e: EventRow; mine: MyPlayer[]; att: AttendanceRow[]; locale: string }) {
  const { t } = useI18n();
  return (
    <ListItem
      title={e.title}
      subtitle={[formatEventTime(e, locale), e.venue?.name, teamNames(e)].filter(Boolean).join(' · ')}
      leading={<IconTile name={KIND_ICON[e.kind]} tone={e.cancelled_at ? 'accent' : e.kind === 'game' ? 'success' : 'brand'} />}
      href={{ pathname: '/event/[id]', params: { id: e.id } }}
      trailing={replyPill(e, mine, att, t)}
    />
  );
}

function replyPill(e: EventRow, mine: MyPlayer[], att: AttendanceRow[], t: (k: string) => string) {
  if (e.cancelled_at) return <Pill label={t('calendar.cancelled')} tone="accent" />;
  const mineHere = playersInEvent(e, mine);
  if (!mineHere.length) return undefined;
  const replies = mineHere.map((p) => att.find((a) => a.event_id === e.id && a.player_id === p.id)?.rsvp ?? null);
  if (replies.some((r) => r === null)) return <Pill label={t('event.noReply')} tone="warning" dot />;
  if (replies.every((r) => r === 'yes')) return <Pill label={t('event.yes')} tone="success" />;
  if (replies.every((r) => r === 'no')) return <Pill label={t('event.no')} />;
  return <Pill label={t('event.replied')} />;
}
