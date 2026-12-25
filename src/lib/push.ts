import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';

import { supabase } from './supabase';

/**
 * Push notifications through the Expo Push Service. Sending happens in the database
 * (supabase/migrations/*_push_notifications.sql); this file asks for permission and
 * registers the phone's token.
 *
 * Push needs an installed build (development build, TestFlight or store). Expo Go and the
 * web don't receive push; they keep using the in-app notification centre.
 */

/** The push on/off choice, kept per account: `clubize.push:<user id>`. */
const PREF_PREFIX = 'clubize.push:';
const TOKEN_KEY = 'clubize.pushToken';
/** A token that couldn't be unregistered at sign-out (offline); released at the next sign-in. */
const STALE_KEY = 'clubize.pushStale';

async function prefKey(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  return id ? PREF_PREFIX + id : null;
}

export type PushStatus =
  | 'on'
  | 'off'
  /** The user said no in the system dialog: change it in the phone's settings. */
  | 'denied'
  /** Expo Go, the web or a simulator. */
  | 'unsupported'
  /** The app has no EAS project id yet (run `npx eas-cli init`). */
  | 'noProject';

export const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

export const pushSupported = Platform.OS !== 'web' && !isRunningInExpoGo() && Device.isDevice;

type NotificationsModule = typeof import('expo-notifications');
let loaded: Promise<NotificationsModule> | null = null;
/** Loaded on demand so Expo Go and the web never load the module. */
export function notifications(): Promise<NotificationsModule> | null {
  if (!pushSupported) return null;
  loaded ??= import('expo-notifications');
  return loaded;
}

async function androidChannel(N: NotificationsModule) {
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', {
      name: 'Club',
      importance: N.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: Colors.light.brand,
    });
  }
}

/**
 * Registers this phone for push if the user hasn't switched it off.
 * `ask` shows the system permission dialog when the user hasn't decided yet.
 */
export async function enablePush(ask: boolean): Promise<PushStatus> {
  const load = notifications();
  if (!load || !supabase) return 'unsupported';
  if (!projectId) return 'noProject';
  const N = await load;
  await androidChannel(N);
  let perm = await N.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain && ask) perm = await N.requestPermissionsAsync();
  if (!perm.granted) return perm.canAskAgain ? 'off' : 'denied';

  const { data: token } = await N.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw new Error(error.message);
  const pref = await prefKey();
  await AsyncStorage.multiSet([[TOKEN_KEY, token], ...(pref ? [[pref, 'on'] as [string, string]] : [])]);
  // Registering moved the token to this user, so a token left from the last user is settled.
  if ((await AsyncStorage.getItem(STALE_KEY)) === token) await AsyncStorage.removeItem(STALE_KEY);
  return 'on';
}

/** Stops push to this phone for the signed-in user. Throws when the server can't be reached. */
export async function disablePush(remember = true): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token && supabase) {
    const { error } = await supabase.rpc('unregister_push_token', { p_token: token });
    if (error) throw new Error(error.message);
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
  const pref = remember ? await prefKey() : null;
  if (pref) await AsyncStorage.setItem(pref, 'off');
}

/** Whether the user switched push off in Me. */
export async function pushSwitchedOff(): Promise<boolean> {
  const pref = await prefKey();
  return !!pref && (await AsyncStorage.getItem(pref)) === 'off';
}

/**
 * A token the last user couldn't unregister (signed out offline) still sends their messages
 * to this phone. The next signed-in user releases it, whoever it belongs to.
 */
export async function releaseStaleToken(): Promise<void> {
  const token = await AsyncStorage.getItem(STALE_KEY);
  if (!token || !supabase) return;
  const { error } = await supabase.rpc('release_push_token', { p_token: token });
  if (!error) await AsyncStorage.removeItem(STALE_KEY);
}


/**
 * Signing out also stops push to this phone, so the next user doesn't get the last one's
 * messages. The push choice stays with the account for when it signs in again.
 */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    try {
      await disablePush(false);
    } catch {
      // Offline or the session already expired: release the token at the next sign-in.
      if (token) await AsyncStorage.setItem(STALE_KEY, token);
    }
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // Phone storage failed: still sign out.
  } finally {
    // 'local' clears the session on this phone first, so signing out works offline too.
    await supabase.auth.signOut({ scope: 'local' });
  }
}

/**
 * Deletes the signed-in account and everything that belongs only to it (the database
 * removes the phone's push tokens with it), then signs out. Throws if the server refuses.
 */
export async function deleteMyAccount(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new Error(error.message);
  const pref = await prefKey();
  await AsyncStorage.multiRemove([TOKEN_KEY, ...(pref ? [pref] : [])]);
  await supabase.auth.signOut({ scope: 'local' });
}
