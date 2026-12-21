import { Alert, Platform } from 'react-native';

import i18n from '@/i18n';

/** Asks before something that can't be undone. Uses the browser dialog on the web. */
export function confirmAction(title: string, body: string, okLabel: string, cancelLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  return new Promise((resolve) =>
    Alert.alert(title, body, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}

/** Shows an error message on any platform. */
export function showError(title: string, message: string) {
  // Error codes thrown by the data layer get a translated message.
  if (message === 'not_saved') message = i18n.t('common.notSaved');
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
