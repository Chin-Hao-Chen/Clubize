import { useColorScheme as useSystemScheme } from 'react-native';

import { useThemeSchemeOrNull } from '@/theme/ThemeProvider';

// 深淺色以「我」頁的外觀設定為準（ThemeProvider），沒有設定時跟隨系統
export function useColorScheme() {
  const system = useSystemScheme();
  return useThemeSchemeOrNull() ?? system;
}
