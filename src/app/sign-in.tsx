import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { signInWithPastedLink } from '@/lib/auth-link';
import { friendlyError } from '@/lib/errors';
import { signInWithGoogle } from '@/lib/oauth';
import { passwordProblem, resendConfirmation, sendResetLink, signInWithPassword, signUp } from '@/lib/password-auth';

const RESEND_SECONDS = 60;
// signIn：email + 密碼；signUp：註冊；confirm：去收驗證信；forgot：寄重設密碼信；resetSent：等點重設信連結
type Mode = 'signIn' | 'signUp' | 'confirm' | 'forgot' | 'resetSent';

// 登入成功後由 _layout 帶回原本要去的頁面（例如邀請連結）。
export default function SignInScreen() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pasted, setPasted] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // 換畫面時清掉錯誤；驗證信畫面要用剛輸入的密碼登入，所以只有回到登入或改註冊時才清密碼
  function go(next: Mode) {
    setMode(next);
    setError(null);
    setPasted('');
    if (next === 'signUp' || next === 'forgot') {
      setPassword('');
      setConfirm('');
    }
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

  function waitForEmail(next: Mode) {
    go(next);
    setWait(RESEND_SECONDS);
  }

  const doSignIn = () =>
    run(async () => {
      if ((await signInWithPassword(email, password)) === 'needsConfirm') waitForEmail('confirm');
    });

  const doSignUp = () => {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    run(async () => {
      if ((await signUp(email, password)) === 'needsConfirm') waitForEmail('confirm');
    });
  };

  const doResendConfirm = () =>
    run(async () => {
      await resendConfirmation(email);
      setWait(RESEND_SECONDS);
    });

  const doSendReset = () =>
    run(async () => {
      await sendResetLink(email);
      waitForEmail('resetSent');
    });

  const doResendReset = () =>
    run(async () => {
      await sendResetLink(email);
      setWait(RESEND_SECONDS);
    });

  // 在電腦上點連結回不到 App 時，把連結貼進來；之後由 _layout 帶到設定新密碼
  const continueWithLink = () =>
    run(async () => {
      if (!(await signInWithPastedLink(pasted))) setError(t('signIn.notALink'));
    });

  const google = () =>
    run(async () => {
      await signInWithGoogle();
    });

  const validEmail = /\S+@\S+\.\S+/.test(email);
  const shownEmail = email.trim().toLowerCase();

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

  if (mode === 'confirm') {
    return (
      <Screen standalone>
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.checkEmailTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.checkEmailBody', { email: shownEmail })}</ThemedText>
          <ErrorText message={error} />
          <Button icon="log-in-outline" label={t('signIn.confirmedSignIn')} onPress={doSignIn} busy={busy} />
          {openMail}
          <ThemedText type="small" themeColor="textSecondary">
            {t('signIn.notReceived')}
          </ThemedText>
          {resendButton(doResendConfirm)}
          <Button label={t('signIn.forgot')} variant="ghost" onPress={() => go('forgot')} />
          {backButton}
        </Card>
      </Screen>
    );
  }

  if (mode === 'forgot' || mode === 'resetSent') {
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
              <Button icon="paper-plane" label={t('signIn.sendLink')} onPress={doSendReset} busy={busy} disabled={!validEmail} />
            </>
          ) : (
            <>
              <ThemedText themeColor="textSecondary">{t('signIn.resetSent', { email: shownEmail })}</ThemedText>
              {openMail}
              <Field
                label={t('signIn.pasteLink')}
                value={pasted}
                onChangeText={setPasted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://…"
              />
              <ErrorText message={error} />
              <Button icon="link" label={t('signIn.useLink')} variant="secondary" onPress={continueWithLink} busy={busy} disabled={!pasted.trim()} />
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
          <>
            <Field
              label={t('signIn.password')}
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
