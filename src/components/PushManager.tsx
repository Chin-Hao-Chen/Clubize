import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { useRepo } from '@/data/DataProvider';
import { useMe, useNotifications } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { enablePush, notifications, pushSwitchedOff, releaseStaleToken } from '@/lib/push';
import { supabase } from '@/lib/supabase';

type PushData = { notificationId?: string; linkType?: 'event' | 'post' | 'join_request' | 'player' | null; linkId?: string | null };

/** Opens what a push message points at. */
function openLink(data: PushData) {
  if (data.linkType === 'event' && data.linkId) router.push({ pathname: '/event/[id]', params: { id: data.linkId } });
  else if (data.linkType === 'post' && data.linkId) router.push({ pathname: '/news/[id]', params: { id: data.linkId } });
  else if (data.linkType === 'join_request') router.push('/approvals');
  else if (data.linkType === 'player' && data.linkId) router.push({ pathname: '/player/[id]', params: { id: data.linkId } });
  else router.push('/notifications');
}

/**
 * Runs once the user is signed in to a club: registers the phone for push (asking the first
 * time), keeps the profile language in step for push texts, opens tapped notifications
 * and keeps the app badge equal to the unread count. Renders nothing.
 */
export function PushManager() {
  const repo = useRepo();
  const me = useMe();
  const { lang } = useLang();
  const qc = useQueryClient();
  const list = useNotifications();
  const signedIn = repo.mode === 'supabase' && !!me.data && me.data.access !== 'guest';
  const unread = list.data?.filter((n) => !n.readAt).length ?? 0;

  // Register (or refresh) this phone's token.
  useEffect(() => {
    if (!signedIn) return;
    (async () => {
      if (!(await pushSwitchedOff())) await enablePush(true);
      // After registering: a token the last user left behind may be this phone's own.
      await releaseStaleToken();
    })().catch(() => undefined);
  }, [signedIn]);

  // Push texts are written in the profile's language.
  useEffect(() => {
    if (signedIn && supabase) supabase.rpc('set_my_locale', { p_locale: lang }).then(() => undefined);
  }, [signedIn, lang]);

  // Foreground messages show as banners and refresh the bell; taps open the linked screen.
  useEffect(() => {
    const load = notifications();
    if (!signedIn || !load) return;
    let subs: { remove(): void }[] = [];
    let cancelled = false;
    load.then((N) => {
      if (cancelled) return;
      N.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
      });
      const refresh = () => qc.invalidateQueries({ queryKey: [repo.clubId, 'notifications'] });
      const open = (data: PushData) => {
        if (data.notificationId) repo.markNotificationRead(data.notificationId).finally(refresh);
        openLink(data);
      };
      subs = [
        N.addNotificationReceivedListener(refresh),
        N.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data as PushData)),
      ];
      // The app was opened by tapping a notification.
      const last = N.getLastNotificationResponse();
      if (last && !cancelled) {
        open(last.notification.request.content.data as PushData);
        N.clearLastNotificationResponse();
      }
    });
    return () => {
      cancelled = true;
      subs.forEach((s) => s.remove());
    };
  }, [signedIn, qc, repo]);

  // App icon badge = unread notifications.
  useEffect(() => {
    const load = notifications();
    if (signedIn && load && list.data) load.then((N) => N.setBadgeCountAsync(unread));
  }, [signedIn, unread, list.data]);

  return null;
}
