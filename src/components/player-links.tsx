import { useState } from 'react';

import { ConfirmButton } from '@/components/confirm-button';
import { AddPanel, Card, EmptyState, ErrorText, ListItem, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { addGuardian, linkPlayerUser, removeGuardian, unlinkMe } from '@/lib/links';
import { canCoach } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Person = { user_id: string; name: string };

// 球員頁的綁定區塊：教練設定本人帳號與家長；本人或家長可以自己解除綁定
export function PlayerLinks({ playerId }: { playerId: string }) {
  const { t } = useI18n();
  const { session } = useAuth();
  const { current } = useClubs();
  const me = session?.user.id ?? null;
  const clubId = current?.id ?? null;
  const coach = canCoach(current?.role);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, reload } = useLoad(async () => {
    const player = await must<{ user_id: string | null }>(supabase.from('players').select('user_id').eq('id', playerId).single());
    // 教練看得到這位球員所有家長；一般成員只看得到自己的那筆
    const guardians = await must<{ user_id: string }[]>(supabase.from('player_guardians').select('user_id').eq('player_id', playerId));
    let members: Person[] = [];
    if (clubId) {
      const rows = await must<{ user_id: string }[]>(supabase.from('club_members').select('user_id').eq('club_id', clubId));
      const profiles = await must<Person[]>(
        supabase.from('profiles').select('user_id, name:display_name').in('user_id', rows.map((r) => r.user_id)),
      );
      members = profiles.sort((a, b) => a.name.localeCompare(b.name));
    }
    return { self: player.user_id, guardians: guardians.map((g) => g.user_id), members };
  }, [playerId, clubId]);

  if (!data || !me) return null;
  const name = (id: string) => data.members.find((m) => m.user_id === id)?.name ?? '—';
  const linkedToMe = data.self === me || data.guardians.includes(me);

  async function run(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, close?: () => void) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    close?.();
    await reload();
  }

  if (!coach) {
    if (!linkedToMe) return null;
    return (
      <Section title={data.self === me ? t('links.account') : t('links.parents')}>
        <ErrorText message={error} />
        <Card>
          <ConfirmButton label={t('links.unlinkMe')} busy={busy === 'me'} onConfirm={() => run('me', () => unlinkMe(playerId))} />
        </Card>
      </Section>
    );
  }

  return (
    <>
      <ErrorText message={error} />
      <Section title={t('links.account')}>
        {data.self ? (
          <ListItem
            title={name(data.self)}
            trailingAction
            trailing={<ConfirmButton compact label={t('links.clear')} busy={busy === 'self-clear'} onConfirm={() => run('self-clear', () => linkPlayerUser(playerId, null))} />}
          />
        ) : (
          <EmptyState icon="person-outline" text={t('links.noAccount')} />
        )}
        <AddPanel label={t('links.setAccount')}>
          {(close) => <MemberPicker members={data.members} exclude={data.self ? [data.self] : []} onPick={(userId) => run('self', () => linkPlayerUser(playerId, userId), close)} />}
        </AddPanel>
      </Section>
      <Section title={t('links.parents')}>
        {data.guardians.length ? (
          data.guardians.map((g) => (
            <ListItem
              key={g}
              title={name(g)}
              trailingAction
              trailing={<ConfirmButton compact label={t('links.remove')} busy={busy === `g-${g}`} onConfirm={() => run(`g-${g}`, () => removeGuardian(playerId, g))} />}
            />
          ))
        ) : (
          <EmptyState icon="people-outline" text={t('links.noParents')} />
        )}
        <AddPanel label={t('links.addParent')}>
          {(close) => <MemberPicker members={data.members} exclude={data.guardians} onPick={(userId) => run('guardian', () => addGuardian(playerId, userId), close)} />}
        </AddPanel>
      </Section>
    </>
  );
}

// 從俱樂部成員中選一位（已經綁定的不列出）
function MemberPicker({ members, exclude, onPick }: { members: Person[]; exclude: string[]; onPick: (userId: string) => void }) {
  const { t } = useI18n();
  const options = members.filter((m) => !exclude.includes(m.user_id));
  if (!options.length) return <EmptyState icon="people-outline" text={t('links.noCandidates')} />;
  return (
    <>
      {options.map((m) => (
        <ListItem key={m.user_id} title={m.name} onPress={() => onPick(m.user_id)} />
      ))}
    </>
  );
}
