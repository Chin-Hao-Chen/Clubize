import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { SignUpRole } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { supabase } from '@/lib/supabase';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { PrivacyNotice } from './onboarding/PrivacyNotice';
import { Button, Card, T } from './ui';

/**
 * Supabase Auth sign-in: e-mail + password (also what App Review test accounts use),
 * or a one-time code by e-mail. Apple and Google sign-in come with the store builds.
 */
export function SignIn({ role = null, onBack }: { role?: SignUpRole | null; onBack?: () => void } = {}) {
  const { colors } = useTheme();
  const { t } = useLang();
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = [styles.input, { borderColor: colors.line, color: colors.ink, backgroundColor: colors.card }];
  const cleanEmail = email.trim();
  const emailOk = cleanEmail.includes('@');

  async function run(fn: () => Promise<{ error: { message: string } | null }>) {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(e.message);
  }

  const signIn = () => run(() => supabase!.auth.signInWithPassword({ email: cleanEmail, password }));

  const signUp = () =>
    run(async () => {
      const res = await supabase!.auth.signUp({ email: cleanEmail, password });
      // With "Confirm email" on, there is no session until the link in the e-mail is opened.
      if (!res.error && !res.data.session) setNotice(t('auth.checkEmail', { email: cleanEmail }));
      return res;
    });

  const sendCode = () =>
    run(async () => {
      const res = await supabase!.auth.signInWithOtp({ email: cleanEmail, options: { shouldCreateUser: true } });
      if (!res.error) setCodeSentTo(cleanEmail);
      return res;
    });

  const verifyCode = () => run(() => supabase!.auth.verifyOtp({ email: codeSentTo!, token: code.trim(), type: 'email' }));

  const switchMode = () => {
    setMode(mode === 'password' ? 'code' : 'password');
    setError(null);
    setNotice(null);
    setCodeSentTo(null);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <Card style={{ width: '100%', maxWidth: 420 }}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" hitSlop={8} style={styles.back}>
            <Ionicons name="chevron-back" size={18} color={colors.accentText} />
            <T variant="smallStrong" color={colors.accentText}>{t('common.back')}</T>
          </Pressable>
        ) : null}
        <T variant="title">{role ? t('auth.createAs', { role: t(`roles.${role}`) }) : t('auth.title')}</T>
        {role && role !== 'fan' ? <T variant="small">{t('auth.approvalNote')}</T> : null}
        <T variant="small">
          {mode === 'password' ? t('auth.introPassword') : codeSentTo ? t('auth.sent', { email: codeSentTo }) : t('auth.intro')}
        </T>

        {mode === 'code' && codeSentTo ? (
          <TextInput
            style={input}
            value={code}
            onChangeText={setCode}
            placeholder={t('auth.code')}
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel={t('auth.code')}
          />
        ) : (
          <TextInput
            style={input}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.email')}
            placeholderTextColor={colors.muted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabel={t('auth.email')}
          />
        )}

        {mode === 'password' ? (
          <TextInput
            style={input}
            value={password}
            onChangeText={setPassword}
            placeholder={t('auth.password')}
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            accessibilityLabel={t('auth.password')}
          />
        ) : null}

        {error ? <T variant="small" color={colors.danger}>{error}</T> : null}
        {notice ? <T variant="small" color={colors.okFg}>{notice}</T> : null}

        <View style={{ gap: space.sm }}>
          {mode === 'password' ? (
            <>
              <Button
                label={role ? t('auth.createAccount') : t('auth.signIn')}
                onPress={role ? signUp : signIn}
                disabled={busy || !emailOk || password.length < 8}
              />
              <Button
                label={role ? t('auth.signIn') : t('auth.createAccount')}
                variant="secondary"
                onPress={role ? signIn : signUp}
                disabled={busy || !emailOk || password.length < 8}
              />
            </>
          ) : codeSentTo ? (
            <Button label={t('auth.verify')} onPress={verifyCode} disabled={busy || code.trim().length < 6} />
          ) : (
            <Button label={t('auth.sendCode')} onPress={sendCode} disabled={busy || !emailOk} />
          )}
        </View>

        <SignUpPrivacy />

        <Pressable onPress={switchMode} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', paddingVertical: space.xs }}>
          <T variant="smallStrong" color={colors.accentText}>
            {mode === 'password' ? t('auth.useCode') : t('auth.usePassword')}
          </T>
        </Pressable>
      </Card>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: 16 },
});

/** Store reviewers and the nDSG expect the privacy notice before an account is created. */
function SignUpPrivacy() {
  const { colors } = useTheme();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <T variant="caption">{t('auth.privacyNote')}</T>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" hitSlop={8}>
        <T variant="smallStrong" color={colors.accentText}>{open ? t('join.hidePrivacy') : t('join.readPrivacy')}</T>
      </Pressable>
      {open ? <PrivacyNotice clubName={t('privacy.yourClub')} /> : null}
    </View>
  );
}
