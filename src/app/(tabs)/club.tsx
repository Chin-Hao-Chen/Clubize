import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ClubLogo } from '@/components/club-logo';
import { ConfirmButton } from '@/components/confirm-button';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, ListItem, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { pickClubLogo, setClubLogo } from '@/lib/club-logo';
import { useClubs } from '@/lib/clubs';
import { canCoach, canManage, ROLES, roleKey, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { loadTeams, type Team } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

type Member = { user_id: string; role: Role; title: string | null; name: string };
type Invite = { code: string; role: Role; expires_at: string };

export default function ClubScreen() {
  const { t, lang, setLang, locale } = useI18n();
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
  const [inviteRole, setInviteRole] = useState<Role>('player');
  const [name, setName] = useState<string | null>(null);
  const [title, setTitle] = useState<Record<string, string>>({});

  const { data, error: loadError, reload } = useLoad(async () => {
    if (!clubId) return { members: [] as Member[], invites: [] as Invite[], teams: [] as Team[] };
    const rows = await must<{ user_id: string; role: Role; title: string | null }[]>(supabase.from('club_members').select('user_id, role, title').eq('club_id', clubId));
    const profiles = await must<{ user_id: string; display_name: string }[]>(
      supabase.from('profiles').select('user_id, display_name').in('user_id', rows.map((r) => r.user_id)),
    );
    const names = new Map(profiles.map((p) => [p.user_id, p.display_name]));
    const members = rows
      .map((r) => ({ ...r, name: names.get(r.user_id) ?? '—' }))
      .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
    const invites = admin
      ? await must<Invite[]>(
          supabase
            .from('invites')
            .select('code, role, expires_at')
            .eq('club_id', clubId)
            .is('revoked_at', null)
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: false }),
        )
      : [];
    return { members, invites, teams: await loadTeams(clubId) };
  }, [clubId, admin]);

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
  // 換 logo 或移除：uri 為 null 代表移除；取消選圖時什麼都不做
  async function changeLogo(remove: boolean) {
    setError(null);
    const uri = remove ? null : await pickClubLogo().catch((e: Error) => (setError(e.message), null));
    if (!remove && !uri) return;
    setBusy('logo');
    try {
      await setClubLogo(clubId!, uri, current!.logoPath);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  async function createInvite() {
    setBusy('invite');
    setError(null);
    const { data: inv, error: e } = await supabase.rpc('create_invite', { p_club_id: clubId, p_role: inviteRole });
    setBusy(null);
    if (e) return setError(e.message);
    router.push({ pathname: '/invite/[code]', params: { code: (inv as Invite).code } });
  }

  return (
    <Screen title={current.name} subtitle={t(roleKey(current.role))} titleIcon={<ClubLogo name={current.name} url={current.logoUrl} />} tab>
      <ErrorText message={error ?? loadError} />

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

      {admin ? (
        <Section title={t('club.invite')}>
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              {t('club.inviteRole')}
            </ThemedText>
            <Segmented options={ROLES.map((r) => ({ value: r, label: t(roleKey(r)) }))} value={inviteRole} onChange={setInviteRole} />
            <Button icon="qr-code" label={t('club.createInvite')} onPress={createInvite} busy={busy === 'invite'} />
          </Card>
          <ThemedText type="label" themeColor="textSecondary">
            {t('club.activeInvites')}
          </ThemedText>
          {data?.invites.length ? (
            data.invites.map((inv) => (
              <Card key={inv.code}>
                <ListItem
                  title={inv.code}
                  subtitle={`${t(roleKey(inv.role))} · ${t('club.expires', { date: date(inv.expires_at) })}`}
                  href={{ pathname: '/invite/[code]', params: { code: inv.code } }}
                />
                <ConfirmButton
                  label={t('club.revoke')}
                  compact
                  busy={busy === `rv-${inv.code}`}
                  onConfirm={() => run(`rv-${inv.code}`, () => supabase.rpc('revoke_invite', { p_code: inv.code }))}
                />
              </Card>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {t('club.noInvites')}
            </ThemedText>
          )}
        </Section>
      ) : null}

      <Section title={data ? t('club.memberCount', { n: data.members.length }) : t('club.members')}>
        {data?.members.map((m) => (
          <Card key={m.user_id}>
            <ListItem
              title={m.user_id === me ? `${m.name} (${t('club.you')})` : m.name}
              subtitle={m.role === 'staff' && m.title ? `${t(roleKey(m.role))} · ${m.title}` : t(roleKey(m.role))}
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

      {admin ? (
        <Section title={t('club.logo')}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <ClubLogo name={current.name} url={current.logoUrl} size={72} />
              <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
                {t('club.logoHint')}
              </ThemedText>
            </View>
            <Button
              icon="image-outline"
              label={current.logoPath ? t('club.changeLogo') : t('club.addLogo')}
              variant="secondary"
              busy={busy === 'logo'}
              onPress={() => changeLogo(false)}
            />
            {current.logoPath ? <ConfirmButton label={t('club.removeLogo')} compact busy={busy === 'logo'} onConfirm={() => changeLogo(true)} /> : null}
          </Card>
        </Section>
      ) : null}

      {admin ? (
        <Section title={t('club.rename')}>
          <Card>
            <Field label={t('club.rename')} value={name ?? current.name} onChangeText={setName} maxLength={60} />
            <Button
              label={t('common.save')}
              variant="secondary"
              disabled={!name?.trim() || name.trim() === current.name}
              busy={busy === 'rename'}
              onPress={() =>
                run('rename', () => supabase.from('clubs').update({ name: name!.trim() }).eq('id', clubId), async () => {
                  setName(null);
                  await refresh();
                })
              }
            />
          </Card>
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
