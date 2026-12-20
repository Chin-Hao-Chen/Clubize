import { router } from 'expo-router';
import { useState } from 'react';

import { ClubLogo } from '@/components/club-logo';
import { ConfirmButton } from '@/components/confirm-button';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, ListItem, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { loadMemberLinks } from '@/lib/links';
import { memberRelations, memberSubtitle, type Relations } from '@/lib/relations';
import { canCoach, canManage, ROLES, roleKey, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { loadTeams, type Team } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

type Member = { user_id: string; role: Role; title: string | null; name: string; rel: Relations };

export default function ClubScreen() {
  const { t, lang, setLang } = useI18n();
  const { session, signOut } = useAuth();
  const { clubs, current, select, refresh } = useClubs();
  const me = session?.user.id;
  const clubId = current?.id ?? null;
  const admin = canManage(current?.role);
  const coach = canCoach(current?.role);
  const [teamName, setTeamName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [title, setTitle] = useState<Record<string, string>>({});

  const { data, error: loadError, reload } = useLoad(async () => {
    if (!clubId) return { members: [] as Member[], teams: [] as Team[] };
    // 成員名單只給管理員與教練（資料庫也只讓他們讀得到）
    if (!coach) return { members: [] as Member[], teams: await loadTeams(clubId) };
    const rows = await must<{ user_id: string; role: Role; title: string | null }[]>(supabase.from('club_members').select('user_id, role, title').eq('club_id', clubId));
    const profiles = await must<{ user_id: string; display_name: string }[]>(
      supabase.from('profiles').select('user_id, display_name').in('user_id', rows.map((r) => r.user_id)),
    );
    const names = new Map(profiles.map((p) => [p.user_id, p.display_name]));
    const { players, guardians } = await loadMemberLinks(clubId);
    const members = rows
      .map((r) => ({ ...r, name: names.get(r.user_id) ?? '—', rel: memberRelations(r.user_id, players, guardians) }))
      .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
    return { members, teams: await loadTeams(clubId) };
  }, [clubId, coach]);

  // 呼叫資料庫函式；成功後重新整理，失敗顯示錯誤
  async function run(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, after?: () => Promise<void>) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    await after?.();
    await reload();
  }

  if (!current || !clubId) return null;

  return (
    <Screen title={current.name} subtitle={t(roleKey(current.role))} titleIcon={<ClubLogo name={current.name} url={current.logoUrl} />} tab>
      <ErrorText message={error ?? loadError} />

      {admin ? (
        <Card>
          <ListItem
            leading={<ClubLogo name={current.name} url={current.logoUrl} size={40} />}
            title={t('club.manage')}
            subtitle={t('club.manageHint')}
            href="/club-manage"
          />
        </Card>
      ) : null}

      <Section title={t('teams.title')}>
        {data && !data.teams.length ? <EmptyState icon="shirt-outline" text={t('teams.none')} /> : null}
        {data?.teams.map((tm) => (
          <ListItem key={tm.id} title={tm.name} href={{ pathname: '/team/[id]', params: { id: tm.id } }} />
        ))}
        {coach ? (
          <AddPanel label={t('teams.create')}>
            {(close) => (
              <>
                <Field label={t('teams.name')} value={teamName} onChangeText={setTeamName} maxLength={60} />
                <Button
                  label={t('teams.create')}
                  disabled={!teamName.trim()}
                  busy={busy === 'team'}
                  onPress={() =>
                    run('team', () => supabase.rpc('create_team', { p_club_id: clubId, p_name: teamName, p_short_name: null, p_color: null }), async () => {
                      setTeamName('');
                      close();
                    })
                  }
                />
              </>
            )}
          </AddPanel>
        ) : null}
      </Section>

      {coach ? (
        <Section title={data ? t('club.memberCount', { n: data.members.length }) : t('club.members')}>
          {data?.members.map((m) => (
            <Card key={m.user_id}>
              <ListItem
                title={m.user_id === me ? `${m.name} (${t('club.you')})` : m.name}
                subtitle={memberSubtitle(t, t(roleKey(m.role)), m.role === 'staff' ? m.title : null, m.rel)}
                onPress={admin ? () => setOpen(open === m.user_id ? null : m.user_id) : undefined}
              />
              {admin && open === m.user_id ? (
                <>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('club.changeRole')}
                  </ThemedText>
                  <Segmented
                    options={ROLES.map((r) => ({ value: r, label: t(roleKey(r)) }))}
                    value={m.role}
                    onChange={(r) =>
                      run('role', () => supabase.rpc('set_member_role', { p_club_id: clubId, p_user_id: m.user_id, p_role: r }), refresh)
                    }
                  />
                  {m.role === 'staff' ? (
                    <>
                      <Field
                        label={t('club.staffTitle')}
                        placeholder={t('club.staffTitlePlaceholder')}
                        maxLength={40}
                        value={title[m.user_id] ?? m.title ?? ''}
                        onChangeText={(v) => setTitle({ ...title, [m.user_id]: v })}
                      />
                      <Button
                        label={t('common.save')}
                        busy={busy === `title-${m.user_id}`}
                        onPress={() =>
                          run(`title-${m.user_id}`, () =>
                            supabase.rpc('set_member_title', { p_club_id: clubId, p_user_id: m.user_id, p_title: (title[m.user_id] ?? m.title ?? '').trim() }),
                          )
                        }
                      />
                    </>
                  ) : null}
                  {m.user_id !== me ? (
                    <ConfirmButton
                      label={t('club.remove')}
                      busy={busy === `rm-${m.user_id}`}
                      onConfirm={() => run(`rm-${m.user_id}`, () => supabase.rpc('remove_member', { p_club_id: clubId, p_user_id: m.user_id }))}
                    />
                  ) : null}
                </>
              ) : null}
            </Card>
          )) ?? <EmptyState icon="people-outline" text={t('common.loading')} />}
        </Section>
      ) : null}

      {clubs.length > 1 ? (
        <Section title={t('club.switchClub')}>
          {clubs.map((c) => (
            <ListItem key={c.id} title={c.name} subtitle={t(roleKey(c.role))} leading={<ClubLogo name={c.name} url={c.logoUrl} size={32} />} onPress={() => select(c.id)} trailing={c.id === clubId ? <ThemedText>✓</ThemedText> : undefined} />
          ))}
        </Section>
      ) : null}

      <Section title={t('club.language')}>
        <Segmented
          options={(Object.keys(languageNames) as Lang[]).map((l) => ({ value: l, label: languageNames[l] }))}
          value={lang}
          onChange={setLang}
        />
      </Section>

      <Section title={t('common.appName')}>
        <Button icon="enter-outline" label={t('club.joinAnother')} variant="secondary" onPress={() => router.push('/join')} />
        <Button icon="add-circle-outline" label={t('club.createAnother')} variant="secondary" onPress={() => router.push('/create-club')} />
        <ConfirmButton
          label={t('club.leave')}
          busy={busy === 'leave'}
          onConfirm={() => run('leave', () => supabase.rpc('remove_member', { p_club_id: clubId, p_user_id: me }), refresh)}
        />
        <Button icon="log-out-outline" label={t('club.signOut')} variant="ghost" onPress={signOut} />
      </Section>
    </Screen>
  );
}
