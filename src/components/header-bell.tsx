import { Stack } from 'expo-router';

import { NotificationBell } from '@/components/domain';

/** 從選單打開的頁面，頂欄右邊也放通知鈴鐺。放在 RequireRepo 裡面，還沒載入俱樂部時不會讀通知。 */
export function HeaderBell() {
  return <Stack.Screen options={{ headerRight: () => <NotificationBell /> }} />;
}
