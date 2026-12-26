import { useState } from 'react';
import { View } from 'react-native';

import { openPost } from '@/components/domain';
import { Button, Card, Chip, Divider, Row, SectionHeader, T } from '@/components/ui';
import { useClubAction, useMyReads, useReadReport } from '@/data/queries';
import type { MyRead, Reader } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { formatFullDate } from '@/lib/dates';

/** 收件人按「我已讀」；不用確認的人不顯示。 */
export function AckCard({ mine, onConfirm, busy }: { mine: MyRead | undefined; onConfirm: () => void; busy: boolean }) {
  const { t, lang } = useLang();
  if (!mine) return null;
  if (mine.readAt) return <T variant="small">{`✓ ${t('news.readConfirmed')} · ${formatFullDate(mine.readAt, lang)}`}</T>;
  return (
    <Card>
      <T variant="small">{t('news.ackNeeded')}</T>
      <Button label={t('news.confirmRead')} icon="checkmark-circle-outline" onPress={onConfirm} disabled={busy} />
    </Card>
  );
}

/** 首頁最上方：我還沒確認的公告。 */
export function PendingAcksCard({ reads }: { reads: MyRead[] }) {
  const { t } = useLang();
  const pending = reads.filter((r) => !r.readAt);
  if (!pending.length) return null;
  return (
    <Card>
      <SectionHeader title={t('news.pendingAcks')} />
      {pending.map((r, i) => (
        <View key={r.postId}>
          {i > 0 ? <Divider /> : null}
          <Row title={r.title} right={<Chip label={t('news.needsAck')} tone="warn" />} onPress={() => openPost(r.postId)} />
        </View>
      ))}
    </Card>
  );
}

/** 管理員與教練：幾個人讀了，點開看誰讀了、誰還沒讀。 */
export function ReadReportCard({ readers, initiallyOpen = false }: { readers: Reader[]; initiallyOpen?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState(initiallyOpen);
  const read = readers.filter((r) => r.readAt);
  const unread = readers.filter((r) => !r.readAt);
  const names = (list: Reader[]) => list.map((r) => r.name || t('news.noName')).join('、');
  return (
    <Card>
      <SectionHeader
        title={t('news.readReceipt', { read: read.length, total: readers.length })}
        actionLabel={readers.length ? (open ? t('news.hideNames') : t('news.showNames')) : undefined}
        onAction={() => setOpen((x) => !x)}
      />
      {open && unread.length ? (
        <View style={{ gap: 2 }}>
          <T variant="smallStrong">{t('news.unreadBy', { n: unread.length })}</T>
          <T>{names(unread)}</T>
        </View>
      ) : null}
      {open && read.length ? (
        <View style={{ gap: 2 }}>
          <T variant="smallStrong">{t('news.readBy', { n: read.length })}</T>
          <T>{names(read)}</T>
        </View>
      ) : null}
    </Card>
  );
}

export function MyAck({ postId }: { postId: string }) {
  const { t } = useLang();
  const reads = useMyReads();
  const confirm = useClubAction((repo, id: string) => repo.confirmRead(id));
  return (
    <AckCard
      mine={reads.data?.find((r) => r.postId === postId)}
      busy={confirm.isPending}
      onConfirm={() => confirm.mutate(postId, { onError: (e) => showError(t('common.error'), e.message) })}
    />
  );
}

export function PendingAcks() {
  const reads = useMyReads();
  return <PendingAcksCard reads={reads.data ?? []} />;
}

export function ReadReport({ postId }: { postId: string }) {
  const report = useReadReport(postId);
  return report.data ? <ReadReportCard readers={report.data} /> : null;
}
