import { useEffect, useState } from 'react';
import { Linking, Pressable } from 'react-native';

import { SwitchRow } from '@/components/form';
import { T } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { disablePush, enablePush, notifications, pushSwitchedOff, type PushStatus } from '@/lib/push';
import { showError } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';

/** The push on/off switch in Me. Where push can't work, says why instead. */
export function PushSetting() {
  const { colors } = useTheme();
  const { t } = useLang();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const load = notifications();
      let next: PushStatus = 'unsupported';
      if (load) {
        const N = await load;
        const perm = await N.getPermissionsAsync();
        if (!perm.granted && !perm.canAskAgain) next = 'denied';
        else next = perm.granted && !(await pushSwitchedOff()) ? 'on' : 'off';
      }
      if (!cancelled) setStatus(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) setStatus(await enablePush(true));
      else {
        await disablePush();
        setStatus('off');
      }
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (status === null) return null;
  if (status === 'unsupported' || status === 'noProject') {
    return (
      <>
        <T variant="bodyStrong">{t('push.title')}</T>
        <T variant="caption">{status === 'unsupported' ? t('push.unsupported') : t('push.noProject')}</T>
      </>
    );
  }
  return (
    <>
      <SwitchRow
        label={t('push.title')}
        hint={status === 'denied' ? t('push.denied') : t('push.hint')}
        value={status === 'on'}
        onChange={busy || status === 'denied' ? () => undefined : toggle}
      />
      {status === 'denied' ? (
        <Pressable onPress={() => Linking.openSettings()} accessibilityRole="link" hitSlop={8} style={{ paddingVertical: 4 }}>
          <T variant="smallStrong" color={colors.accentText}>{t('push.openSettings')}</T>
        </Pressable>
      ) : null}
    </>
  );
}
