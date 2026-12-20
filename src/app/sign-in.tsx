import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { friendlyError } from '@/lib/errors';
import { signInWithGoogle } from '@/lib/oauth';
import {
  confirmSignUp,
  passwordProblem,
  resendSignUpCode,
  resetPassword,
  sendResetCode,
  signInWithPassword,
  signUp,
} from '@/lib/password-auth';

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

// signIn：email + 密碼；signUp：註冊；code：輸入註冊驗證碼；forgot：寄重設密碼驗證碼；reset：驗證碼 + 新密碼
type Mode = 'signIn' | 'signUp' | 'code' | 'forgot' | 'reset';

// 登入成功後由 _layout 帶回原本要去的頁面（例如邀請連結）。
export default function SignInScreen() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function go(next: Mode) {
    setMode(next);
    setError(null);
    setCode('');
    setConfirm('');
    if (next !== 'signIn') setPassword('');
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  const toCode = () => {
    go('code');
    setWait(RESEND_SECONDS);
  };

  const doSignIn = () =>
    run(async () => {
      if ((await signInWithPassword(email, password)) === 'needsCode') toCode();
    });

  const doSignUp = () => {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    run(async () => {
      if ((await signUp(email, password)) === 'needsCode') toCode();
    });
  };

  const doConfirm = (token: string) => run(() => confirmSignUp(email, token));

  const doResendSignUp = () =>
    run(async () => {
      await resendSignUpCode(email);
      setWait(RESEND_SECONDS);
    });

  const doSendReset = () =>
    run(async () => {
      await sendResetCode(email);
      go('reset');
      setWait(RESEND_SECONDS);
    });

  const doResendReset = () =>
    run(async () => {
      await sendResetCode(email);
      setWait(RESEND_SECONDS);
    });

  const doReset = () => {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    run(() => resetPassword(email, code, password));
  };

  const google = () =>
    run(async () => {
      await signInWithGoogle();
    });

  const validEmail = /\S+@\S+\.\S+/.test(email);
  const onlyDigits = (v: string) => v.replace(/\D/g, '').slice(0, CODE_LENGTH);

  const emailField = (
    <Field
      label={t('signIn.email')}
      value={email}
      onChangeText={setEmail}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      autoComplete="email"
      textContentType="username"
      placeholder={t('signIn.emailPlaceholder')}
    />
  );
  const codeField = (onChange: (v: string) => void) => (
    <Field
      label={t('signIn.code')}
      value={code}
      onChangeText={onChange}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={CODE_LENGTH}
      placeholder={'0'.repeat(CODE_LENGTH)}
      style={{ fontSize: 28, letterSpacing: 10, textAlign: 'center', fontVariant: ['tabular-nums'] }}
      autoFocus
    />
  );
  const newPasswordFields = (label: string) => (
    <>
      <Field
        label={label}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder={t('signIn.passwordPlaceholder')}
      />
      <Field
        label={t('signIn.confirmPassword')}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
    </>
  );
  const openMail =
    Platform.OS === 'ios' ? (
      <Button icon="mail" label={t('signIn.openMail')} variant="secondary" onPress={() => Linking.openURL('message://').catch(() => {})} />
    ) : null;
  const resendButton = (onPress: () => void) => (
    <Button
      icon="refresh"
      label={wait > 0 ? t('signIn.resendIn', { n: wait }) : t('signIn.resend')}
      variant="ghost"
      disabled={wait > 0 || busy}
      onPress={onPress}
    />
  );
  const backButton = <Button label={t('signIn.backToSignIn')} variant="ghost" onPress={() => go('signIn')} />;

  if (mode === 'code') {
    return (
      <Screen standalone>
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.signUpTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.sentTo', { email: email.trim().toLowerCase() })}</ThemedText>
          {codeField((v) => {
            const digits = onlyDigits(v);
            setCode(digits);
            if (digits.length === CODE_LENGTH) doConfirm(digits);
          })}
          <ErrorText message={error} />
          <Button icon="checkmark" label={t('signIn.verify')} onPress={() => doConfirm(code)} busy={busy} disabled={code.length !== CODE_LENGTH} />
          {openMail}
          <ThemedText type="small" themeColor="textSecondary">
            {t('signIn.codeHint')}
          </ThemedText>
          {resendButton(doResendSignUp)}
          <Button label={t('signIn.forgot')} variant="ghost" onPress={() => go('forgot')} />
          {backButton}
        </Card>
      </Screen>
    );
  }

  if (mode === 'forgot' || mode === 'reset') {
    return (
      <Screen standalone>
        <Card>
          <IconTile name="key" />
          <ThemedText type="subtitle">{t('signIn.resetTitle')}</ThemedText>
          {mode === 'forgot' ? (
            <>
              <ThemedText themeColor="textSecondary">{t('signIn.resetIntro')}</ThemedText>
              {emailField}
              <ErrorText message={error} />
              <Button icon="paper-plane" label={t('signIn.sendCode')} onPress={doSendReset} busy={busy} disabled={!validEmail} />
            </>
          ) : (
            <>
              <ThemedText themeColor="textSecondary">{t('signIn.sentTo', { email: email.trim().toLowerCase() })}</ThemedText>
              {codeField((v) => setCode(onlyDigits(v)))}
              {newPasswordFields(t('signIn.newPassword'))}
              <ErrorText message={error} />
              <Button
                icon="log-in-outline"
                label={t('signIn.resetBtn')}
                onPress={doReset}
                busy={busy}
                disabled={code.length !== CODE_LENGTH || !password || !confirm}
              />
              {openMail}
              {resendButton(doResendReset)}
            </>
          )}
          {backButton}
        </Card>
      </Screen>
    );
  }

  const signingUp = mode === 'signUp';
  return (
    <Screen standalone>
      <Card>
        <IconTile name="baseball" />
        <ThemedText type="subtitle">{signingUp ? t('signIn.signUpTitle') : t('signIn.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{signingUp ? t('signIn.signUpIntro') : t('signIn.intro')}</ThemedText>
        {emailField}
        {signingUp ? (
          newPasswordFields(t('signIn.password'))
        ) : (
          <Field
            label={t('signIn.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => validEmail && password && doSignIn()}
          />
        )}
        <ErrorText message={error} />
        {signingUp ? (
          <Button icon="person-add" label={t('signIn.signUpBtn')} onPress={doSignUp} busy={busy} disabled={!validEmail || !password || !confirm} />
        ) : (
          <Button icon="log-in-outline" label={t('signIn.signInBtn')} onPress={doSignIn} busy={busy} disabled={!validEmail || !password} />
        )}
        <Button
          label={signingUp ? t('signIn.haveAccount') : t('signIn.noAccount')}
          variant="ghost"
          onPress={() => go(signingUp ? 'signIn' : 'signUp')}
        />
        {signingUp ? null : <Button label={t('signIn.forgot')} variant="ghost" onPress={() => go('forgot')} />}
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {t('signIn.or')}
        </ThemedText>
        <Button icon="logo-google" label={t('signIn.google')} variant="secondary" onPress={google} disabled={busy} />
      </Card>
    </Screen>
  );
}
