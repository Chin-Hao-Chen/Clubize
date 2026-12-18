import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Checkbox, ChoiceChips, TextField } from '@/components/form';
import { Button, Card, T } from '@/components/ui';
import { useDeleteAccount } from '@/components/useDeleteAccount';
import { useDataActions, type ClubAccess, type SignUpRole } from '@/data/DataProvider';
import type { Localized } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { ageOn, clubDateKey, parseSwissDate } from '@/lib/dates';
import { DEFAULT_MIN_OWN_ACCOUNT_AGE, PRIVACY_VERSION } from '@/lib/privacy';
import { signOut } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { PrivacyNotice } from './PrivacyNotice';

type TeamOption = { id: string; name: Localized };

/** Turns a database error into something the applicant can act on. */
function friendlyError(message: string, t: TFunction): string {
  const age = message.match(/under_min_age:(\d+)/);
  if (age) return t('join.tooYoung', { age: Number(age[1]) });
  if (message.includes('already a member')) return t('join.alreadyMember');
  return message;
}

/**
 * Signed in, not yet part of the club: say who you are and send a join request
 * (or follow as a fan). Club staff are approved by club admins; parents and players
 * by the coaches of their team or club admins.
 */
export function JoinForm({
  clubs,
  rejected,
  onSent,
  embedded = false,
}: {
  clubs: Pick<ClubAccess, 'clubId' | 'clubName'>[];
  rejected?: ClubAccess | null;
  onSent?: () => void;
  embedded?: boolean;
}) {
  const { colors } = useTheme();
  const { t, L } = useLang();
  const { refresh, intendedRole, setIntendedRole } = useDataActions();

  const [role, setRole] = useState<SignUpRole | null>(intendedRole ?? rejected?.requestRole ?? null);
  const [clubId, setClubId] = useState(rejected?.clubId ?? clubs[0]?.clubId ?? null);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [teamId, setTeamId] = useState<string | null>(rejected?.requestTeam ?? null);
  const [fullName, setFullName] = useState('');
  const [birth, setBirth] = useState('');
  const [childFirst, setChildFirst] = useState('');
  const [childLast, setChildLast] = useState('');
  const [childBirth, setChildBirth] = useState('');
  const [message, setMessage] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teamsError, setTeamsError] = useState<string | null>(null);
  const deleteAccount = useDeleteAccount();

  const club = clubs.find((c) => c.clubId === clubId);

  useEffect(() => {
    if (!supabase || !clubId) return;
    let cancelled = false;
    // Only this season's teams: archived ones can't take new players.
    supabase.from('teams').select('id, name').eq('club_id', clubId).is('archived_at', null).order('sort').then(({ data, error: e }) => {
      if (cancelled) return;
      setTeams((data as TeamOption[]) ?? []);
      setTeamsError(e ? e.message : null);
    });
    return () => {
      cancelled = true;
    };
  }, [clubId]);

  const today = clubDateKey(new Date());
  const birthKey = parseSwissDate(birth);
  const childBirthKey = childBirth.trim() ? parseSwissDate(childBirth) : null;
  const tooYoung = role === 'player' && birthKey !== null && ageOn(birthKey, today) < DEFAULT_MIN_OWN_ACCOUNT_AGE;

  const needsTeam = role === 'parent' || role === 'player';
  const valid =
    !!role && !!clubId && accepted &&
    (role === 'fan' ||
      (fullName.trim().length >= 2 &&
        (!needsTeam || !!teamId) &&
        (role !== 'player' || (!!birthKey && !tooYoung)) &&
        (role !== 'parent' || (childFirst.trim() && childLast.trim() && (!childBirth.trim() || childBirthKey)))));

  async function submit() {
    if (!supabase || !valid || !role || !clubId) return;
    setBusy(true);
    setError(null);
    const res =
      role === 'fan'
        ? await supabase.rpc('follow_club', { p_club: clubId, p_privacy_version: PRIVACY_VERSION })
        : await supabase.rpc('request_join', {
            p_club: clubId,
            p_role: role,
            p_full_name: fullName.trim(),
            p_privacy_version: PRIVACY_VERSION,
            p_team: teamId,
            p_birth_date: role === 'player' ? birthKey : null,
            p_child_first_name: role === 'parent' ? childFirst.trim() : null,
            p_child_last_name: role === 'parent' ? childLast.trim() : null,
            p_child_birth_date: role === 'parent' ? childBirthKey : null,
            p_message: message.trim() || null,
          });
    setBusy(false);
    if (res.error) {
      setError(friendlyError(res.error.message, t));
      return;
    }
    setIntendedRole(null);
    onSent?.();
    refresh();
  }

  const form = (
    <Card style={{ width: '100%', maxWidth: 560 }}>
      <T variant="title">{t('join.title')}</T>
      <T variant="small">{t('join.intro')}</T>

      {rejected ? (
        <View style={[styles.banner, { backgroundColor: colors.warnBg }]}>
          <T variant="smallStrong" color={colors.warnFg}>{t('join.rejected', { club: rejected.clubName })}</T>
          {rejected.decisionNote ? <T variant="small" color={colors.warnFg}>{`“${rejected.decisionNote}”`}</T> : null}
        </View>
      ) : null}

      {clubs.length > 1 ? (
        <ChoiceChips label={t('join.club')} options={clubs.map((c) => ({ key: c.clubId, label: c.clubName }))} value={clubId} onChange={setClubId} />
      ) : null}

      <ChoiceChips<SignUpRole>
        label={t('join.iAm')}
        options={(['staff', 'parent', 'player', 'fan'] as const).map((r) => ({ key: r, label: t(`roles.${r}`) }))}
        value={role}
        onChange={setRole}
        hint={role ? t(`join.${role}Hint`) : undefined}
      />

      {role && role !== 'fan' ? (
        <>
          <TextField label={t('join.fullName')} value={fullName} onChangeText={setFullName} autoCapitalize="words" maxLength={120} />

          <ChoiceChips
            label={role === 'staff' ? t('join.teamOptional') : role === 'parent' ? t('join.childTeam') : t('join.team')}
            options={[
              ...(role === 'staff' ? [{ key: '', label: t('join.noTeam') }] : []),
              ...teams.map((x) => ({ key: x.id, label: L(x.name) })),
            ]}
            value={teamId ?? (role === 'staff' ? '' : null)}
            onChange={(k) => setTeamId(k || null)}
          />

          {role === 'player' ? (
            <TextField
              label={t('join.birthDate')}
              value={birth}
              onChangeText={setBirth}
              placeholder={t('form.datePlaceholder')}
              keyboardType="numbers-and-punctuation"
              error={birth && !birthKey ? t('form.badDate') : tooYoung ? t('join.tooYoung', { age: DEFAULT_MIN_OWN_ACCOUNT_AGE }) : null}
              hint={t('join.birthHint')}
            />
          ) : null}

          {role === 'parent' ? (
            <>
              <View style={styles.twoCols}>
                <View style={{ flex: 1 }}>
                  <TextField label={t('join.childFirstName')} value={childFirst} onChangeText={setChildFirst} autoCapitalize="words" maxLength={60} />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField label={t('join.childLastName')} value={childLast} onChangeText={setChildLast} autoCapitalize="words" maxLength={60} />
                </View>
              </View>
              <TextField
                label={t('join.childBirthDate')}
                value={childBirth}
                onChangeText={setChildBirth}
                placeholder={t('form.datePlaceholder')}
                keyboardType="numbers-and-punctuation"
                error={childBirth.trim() && !childBirthKey ? t('form.badDate') : null}
                hint={t('join.childBirthHint')}
              />
            </>
          ) : null}

          <TextField label={t('join.message')} value={message} onChangeText={setMessage} multiline maxLength={500} hint={t('join.messageHint')} />
        </>
      ) : null}

      {role ? (
        <>
          <Checkbox label={t('join.acceptPrivacy', { club: club?.clubName ?? '' })} value={accepted} onChange={setAccepted} />
          <Pressable onPress={() => setShowPrivacy(!showPrivacy)} accessibilityRole="button" hitSlop={8}>
            <T variant="smallStrong" color={colors.accentText}>{showPrivacy ? t('join.hidePrivacy') : t('join.readPrivacy')}</T>
          </Pressable>
          {showPrivacy ? <PrivacyNotice clubName={club?.clubName ?? ''} /> : null}
        </>
      ) : null}

      {teamsError ? <T variant="small" color={colors.danger}>{`${t('join.teamsFailed')} ${teamsError}`}</T> : null}
      {error ? <T variant="small" color={colors.danger}>{error}</T> : null}

      <Button label={role === 'fan' ? t('join.follow') : t('join.send')} onPress={submit} disabled={busy || !valid} />
      {!embedded && supabase ? (
        <View style={styles.accountLinks}>
          <Pressable onPress={signOut} accessibilityRole="button" hitSlop={8}>
            <T variant="smallStrong" color={colors.muted}>{t('me.signOut')}</T>
          </Pressable>
          <Pressable onPress={deleteAccount} accessibilityRole="button" hitSlop={8}>
            <T variant="smallStrong" color={colors.danger}>{t('me.deleteAccount')}</T>
          </Pressable>
        </View>
      ) : null}
    </Card>
  );

  if (embedded) return form;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">{form}</ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, paddingVertical: space.xl * 2 },
  banner: { borderRadius: 12, padding: space.md, gap: 4 },
  twoCols: { flexDirection: 'row', gap: space.md },
  accountLinks: { flexDirection: 'row', justifyContent: 'center', gap: space.lg },
});
