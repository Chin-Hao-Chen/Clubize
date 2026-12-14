import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Push notifications through the Expo Push Service. Sending happens in the database
 * (supabase/migrations/*_push_notifications.sql); this file asks for permission and
 * registers the phone's token.
 *
 * Push needs an installed build (development build, TestFlight or store). Expo Go and the
 * web don't receive push; they keep using the in-app notification centre.
 */

const PREF_KEY = 'clubize.push';
const TOKEN_KEY = 'clubize.pushToken';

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
      lightColor: '#1F1E1D',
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
  await AsyncStorage.multiSet([[TOKEN_KEY, token], [PREF_KEY, 'on']]);
  return 'on';
}

/** Stops push to this phone for the signed-in user. */
export async function disablePush(remember = true): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token && supabase) await supabase.rpc('unregister_push_token', { p_token: token });
  await AsyncStorage.removeItem(TOKEN_KEY);
  if (remember) await AsyncStorage.setItem(PREF_KEY, 'off');
}

/** Whether the user switched push off in Me. */
export async function pushSwitchedOff(): Promise<boolean> {
  return (await AsyncStorage.getItem(PREF_KEY)) === 'off';
}

/** Signing out also stops push to this phone, so the next user doesn't get the last one's messages. */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  try {
    await disablePush(false);
  } finally {
    await supabase.auth.signOut();
  }
}
