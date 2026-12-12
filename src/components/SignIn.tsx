import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { useLang } from '@/i18n/useLang';
import { supabase } from '@/lib/supabase';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { Button, Card, T } from './ui';

/** E-mail one-time-code sign-in (Supabase Auth). Apple and Google sign-in come with the store builds. */
export function SignIn() {
  const { colors } = useTheme();
  const { t } = useLang();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = [styles.input, { borderColor: colors.line, color: colors.ink, backgroundColor: colors.card }];

  async function send() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (e) setError(e.message);
    else setSentTo(email.trim());
  }

  async function verify() {
    if (!supabase || !sentTo) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ email: sentTo, token: code.trim(), type: 'email' });
    setBusy(false);
    if (e) setError(e.message);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <Card style={{ width: '100%', maxWidth: 420 }}>
        <T variant="title">{t('auth.title')}</T>
        <T variant="small">{sentTo ? t('auth.sent', { email: sentTo }) : t('auth.intro')}</T>
        {sentTo ? (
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
        {error ? <T variant="small" color={colors.danger}>{error}</T> : null}
        <View>
          {sentTo ? (
            <Button label={t('auth.verify')} onPress={verify} disabled={busy || code.trim().length < 6} />
          ) : (
            <Button label={t('auth.sendCode')} onPress={send} disabled={busy || !email.includes('@')} />
          )}
        </View>
      </Card>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: 16 },
});
