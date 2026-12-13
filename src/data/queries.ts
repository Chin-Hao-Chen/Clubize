import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepo } from './DataProvider';
import type { EventScope, PostFilter } from './repository';
import type { AbsenceReason, RsvpStatus } from './types';

/** React Query hooks over the repository. Keys start with the club id so clubs never share cache. */
const useKey = () => useRepo().clubId;

export function useClub() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'club'], queryFn: () => repo.getClub() });
}

export function useMe() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'me'], queryFn: () => repo.getMe() });
}

export function useTeams() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'teams'], queryFn: () => repo.listTeams() });
}

export function useTeam(teamId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'team', teamId], queryFn: () => repo.getTeam(teamId) });
}

export function usePlayers(teamId: string | null | undefined) {
  const repo = useRepo();
  return useQuery({
    queryKey: [useKey(), 'players', teamId],
    queryFn: () => repo.listPlayers(teamId!),
    enabled: !!teamId,
  });
}

export function usePlayer(playerId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'player', playerId], queryFn: () => repo.getPlayer(playerId) });
}

export function usePlayerStats(playerId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'playerStats', playerId], queryFn: () => repo.getPlayerStats(playerId) });
}

export function useEvents(scope: EventScope, opts: { from?: string; limit?: number } = {}) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'events', scope, opts], queryFn: () => repo.listEvents(scope, opts) });
}

export function useEvent(eventId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'event', eventId], queryFn: () => repo.getEvent(eventId) });
}

export function useAttendance(eventId: string | undefined) {
  const repo = useRepo();
  return useQuery({
    queryKey: [useKey(), 'attendance', eventId],
    queryFn: () => repo.listAttendance(eventId!),
    enabled: !!eventId,
  });
}

export function useAttendanceSummary(eventId: string | undefined, enabled: boolean) {
  const repo = useRepo();
  return useQuery({
    queryKey: [useKey(), 'attendanceSummary', eventId],
    queryFn: () => repo.getAttendanceSummary(eventId!),
    enabled: !!eventId && enabled,
  });
}

export function useSetRsvp() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { eventId: string; playerId: string; status: RsvpStatus; reason: AbsenceReason | null }) =>
      repo.setRsvp(v.eventId, v.playerId, v.status, v.reason),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [key, 'attendance', v.eventId] });
      qc.invalidateQueries({ queryKey: [key, 'attendanceSummary', v.eventId] });
    },
  });
}

export function useSetCheckIn() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { eventId: string; playerId: string; present: boolean }) => repo.setCheckIn(v.eventId, v.playerId, v.present),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: [key, 'attendance', v.eventId] }),
  });
}

export function usePosts(filter: PostFilter, opts: { limit?: number } = {}) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'posts', filter, opts], queryFn: () => repo.listPosts(filter, opts) });
}

export function usePost(postId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'post', postId], queryFn: () => repo.getPost(postId) });
}

export function usePostRead(postId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'postRead', postId], queryFn: () => repo.hasRead(postId) });
}

export function useReadReceipt(postId: string | undefined) {
  const repo = useRepo();
  return useQuery({
    queryKey: [useKey(), 'readReceipt', postId],
    queryFn: () => repo.getReadReceipt(postId!),
    enabled: !!postId,
  });
}

export function useConfirmRead() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (postId: string) => repo.confirmRead(postId),
    onSuccess: (_d, postId) => {
      qc.invalidateQueries({ queryKey: [key, 'postRead', postId] });
      qc.invalidateQueries({ queryKey: [key, 'readReceipt', postId] });
    },
  });
}

export function useNotifications() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'notifications'], queryFn: () => repo.listNotifications() });
}

export function useMarkNotificationRead() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (id: string | 'all') => (id === 'all' ? repo.markAllNotificationsRead() : repo.markNotificationRead(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: [key, 'notifications'] }),
  });
}
