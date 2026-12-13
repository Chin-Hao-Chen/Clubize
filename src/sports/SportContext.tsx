import { createContext, useContext, type ReactNode } from 'react';

import type { SportId } from '@/data/types';

/**
 * The club's main sport. Picks the wording (team or group, game or competition…) through
 * i18n context keys such as `tabs.teams_judo`. Baseball uses the plain keys.
 */
const SportContext = createContext<SportId>('baseball');

export function SportProvider({ sport, children }: { sport: SportId; children: ReactNode }) {
  return <SportContext.Provider value={sport}>{children}</SportContext.Provider>;
}

export function useClubSport(): SportId {
  return useContext(SportContext);
}
