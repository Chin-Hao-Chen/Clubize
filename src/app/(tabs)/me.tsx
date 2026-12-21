import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';

import { ClubLogo } from '@/components/club-logo';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, Field, ListItem, Row, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { canChangePassword, signInMethods } from '@/lib/account';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { friendlyError } from '@/lib/errors';
import { loadMyPlayers } from '@/lib/events';
import { roleKey } from '@/lib/roles';
import { getThemePref, setThemePref, subscribeThemePref, type ThemePref } from '@/lib/theme-pref';
import { useLoad } from '@/lib/use-load';

// 「我」分頁：跟目前選哪個俱樂部無關的個人資料、球員、俱樂部清單、設定與帳號
export default function MeScreen() {
  const { t, lang, setLang } = useI18n();
  const { session, profile, saveName, signOut } = useAuth();
  const { clubs, current, select } = useClubs();
  const userId = session?.user.id ?? '';
  const methods = signInMethods(session?.user);
  const theme = useSyncExternalStore(subscribeThemePref, getThemePref, getThemePref);
  const name = profile?.display_name ?? '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: players, error: loadError } = useLoad(() => (userId ? loadMyPlayers(userId) : Promise.resolve([])), [userId]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveName(draft);
      setEditing(false);
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  const methodLabel = methods.map((m) => t(m === 'email' ? 'me.methodEmail' : 'me.methodGoogle')).join('、');

  return (
    <Screen title={t('tabs.me')} tab>
      <ErrorText message={error ?? loadError} />
      <Card>
        <Row>
          <ClubLogo name={name || '?'} url={null} size={56} />
          <ThemedText type="subtitle">{name}</ThemedText>
        </Row>
        {session?.user.email ? <ThemedText themeColor="textSecondary">{session.user.email}</ThemedText> : null}
        {methods.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('me.signedInWith', { methods: methodLabel })}
          </ThemedText>
        ) : null}
        {editing ? (
          <>
            <Field label={t('me.name')} value={draft} onChangeText={setDraft} maxLength={60} autoFocus />
            <Row>
              <Button label={t('common.save')} disabled={!draft.trim() || draft.trim() === name} busy={busy} onPress={save} />
              <Button label={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
            </Row>
          </>
        ) : (
          <Button
            icon="create-outline"
            label={t('me.editName')}
            variant="secondary"
            compact
            onPress={() => {
              setDraft(name);
              setEditing(true);
            }}
          />
        )}
      </Card>

      <Section title={t('me.myPlayers')}>
        {players && !players.length ? <EmptyState icon="person-outline" text={t('me.noPlayers')} /> : null}
        {players?.map((p) => (
          <ListItem
            key={p.id}
            title={p.name}
            subtitle={p.self ? `${t('home.me')} · ${t('me.careerStats')}` : t('me.careerStats')}
            href={{ pathname: '/player/[id]', params: { id: p.id } }}
          />
        ))}
      </Section>

      <Section title={t('me.myClubs')}>
        {clubs.map((c) => (
          <ListItem
            key={c.id}
            title={c.name}
            subtitle={t(roleKey(c.role))}
            leading={<ClubLogo name={c.name} url={c.logoUrl} size={32} />}
            onPress={() => select(c.id)}
            trailing={c.id === current?.id ? <ThemedText>✓</ThemedText> : undefined}
          />
        ))}
        <Button icon="enter-outline" label={t('club.joinAnother')} variant="secondary" onPress={() => router.push('/join')} />
        <Button icon="add-circle-outline" label={t('club.createAnother')} variant="secondary" onPress={() => router.push('/create-club')} />
      </Section>

      <Section title={t('me.settings')}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('me.language')}
        </ThemedText>
        <Segmented
          options={(Object.keys(languageNames) as Lang[]).map((l) => ({ value: l, label: languageNames[l] }))}
          value={lang}
          onChange={setLang}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t('me.appearance')}
        </ThemedText>
        <Segmented<ThemePref>
          options={[
            { value: 'auto', label: t('me.themeAuto') },
            { value: 'light', label: t('me.themeLight') },
            { value: 'dark', label: t('me.themeDark') },
          ]}
          value={theme}
          onChange={setThemePref}
        />
      </Section>

      <Section title={t('me.account')}>
        {canChangePassword(methods) ? (
          <Button icon="key-outline" label={t('me.changePassword')} variant="secondary" onPress={() => router.push('/change-password')} />
        ) : null}
        <Button icon="log-out-outline" label={t('club.signOut')} variant="ghost" onPress={signOut} />
      </Section>
    </Screen>
  );
}
