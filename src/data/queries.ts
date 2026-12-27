import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepo } from './DataProvider';
import type { EventScope, PostFilter } from './repository';
import type { EventInput, PostInput, RsvpStatus } from './types';

/** React Query 包裝。key 以俱樂部 id 開頭，切換俱樂部時不共用快取。 */
const useKey = () => useRepo().scope;

export function usePlayerStats(playerId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'playerStats', playerId], queryFn: () => repo.getPlayerStats(playerId), enabled: !!playerId });
}

/** 全俱樂部球員的每季成績（紀錄分頁）。 */
export function useClubStats() {
  const repo = useRepo();
  return useQuery({
    queryKey: [useKey(), 'clubStats'],
    queryFn: async () => repo.listPlayerStats((await repo.listClubPlayers()).map((p) => p.id)),
  });
}

export function useGames() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'games'], queryFn: () => repo.listGames() });
}

export function useLiveGames() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'liveGames'], queryFn: () => repo.listLiveGames() });
}

export function useGuestTeams(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'guestTeams'], queryFn: () => repo.listGuestTeams(), enabled });
}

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
  return useQuery({ queryKey: [useKey(), 'team', teamId], queryFn: () => repo.getTeam(teamId), enabled: !!teamId });
}

export function usePlayers(teamId: string | null | undefined) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'players', teamId], queryFn: () => repo.listPlayers(teamId!), enabled: !!teamId });
}

/** 全俱樂部的球員，不分球隊。 */
export function useClubPlayers() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'clubPlayers'], queryFn: () => repo.listClubPlayers() });
}

export function usePlayer(playerId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'player', playerId], queryFn: () => repo.getPlayer(playerId), enabled: !!playerId });
}

export function useEvents(scope: EventScope, range: { from: string; to: string }) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'events', scope, range], queryFn: () => repo.listEvents(scope, range) });
}

export function useEvent(eventId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'event', eventId], queryFn: () => repo.getEvent(eventId), enabled: !!eventId });
}

export function useVenues() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'venues'], queryFn: () => repo.listVenues() });
}

export function useAttendance(eventId: string | undefined) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'attendance', eventId], queryFn: () => repo.listAttendance(eventId!), enabled: !!eventId });
}

export function useAttendanceSummary(eventId: string | undefined, enabled: boolean) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'attendanceSummary', eventId], queryFn: () => repo.getAttendanceSummary(eventId!), enabled: !!eventId && enabled });
}

export function useSetRsvp() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { eventId: string; playerId: string; status: RsvpStatus; reason: string | null }) => repo.setRsvp(v.eventId, v.playerId, v.status, v.reason),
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

/** 活動有變動時，行程、首頁與活動頁一起更新。 */
function useInvalidateEvents() {
  const qc = useQueryClient();
  const key = useKey();
  return () => {
    qc.invalidateQueries({ queryKey: [key, 'events'] });
    qc.invalidateQueries({ queryKey: [key, 'event'] });
    qc.invalidateQueries({ queryKey: [key, 'games'] });
    qc.invalidateQueries({ queryKey: [key, 'guestTeams'] });
  };
}

export function useSaveEvent() {
  const repo = useRepo();
  const done = useInvalidateEvents();
  return useMutation({
    mutationFn: (v: { eventId: string | null; input: EventInput; starts?: string[] }) =>
      v.eventId ? repo.updateEvent(v.eventId, v.input).then(() => v.eventId!) : repo.createEvent(v.input, v.starts),
    onSuccess: done,
  });
}

export function useSetEventCancelled() {
  const repo = useRepo();
  const done = useInvalidateEvents();
  return useMutation({ mutationFn: (v: { eventId: string; cancelled: boolean }) => repo.setEventCancelled(v.eventId, v.cancelled), onSuccess: done });
}

export function useDeleteEvent() {
  const repo = useRepo();
  const done = useInvalidateEvents();
  return useMutation({ mutationFn: (eventId: string) => repo.deleteEvent(eventId), onSuccess: done });
}

export function usePosts(filter: PostFilter, opts: { limit?: number } = {}) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'posts', filter, opts], queryFn: () => repo.listPosts(filter, opts) });
}

export function usePost(postId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'post', postId], queryFn: () => repo.getPost(postId), enabled: !!postId });
}

/** 需要我確認已讀的公告。 */
export function useMyReads() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'myReads'], queryFn: () => repo.listMyReads() });
}

/** 已讀統計：只有管理員與教練的畫面使用。 */
export function useReadReport(postId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'readReport', postId], queryFn: () => repo.getReadReport(postId), staleTime: 0 });
}

export function useSavePost() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { postId: string | null; input: PostInput }) => repo.savePost(v.postId, v.input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [key, 'posts'] });
      qc.invalidateQueries({ queryKey: [key, 'post'] });
      qc.invalidateQueries({ queryKey: [key, 'myReads'] });
      qc.invalidateQueries({ queryKey: [key, 'readReport'] });
    },
  });
}

export function useDeletePost() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({ mutationFn: (postId: string) => repo.deletePost(postId), onSuccess: () => qc.invalidateQueries({ queryKey: [key, 'posts'] }) });
}

export function useNotifications() {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'notifications'], queryFn: () => repo.listNotifications() });
}

export function useMarkNotificationsRead() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (id: string | 'all') => (id === 'all' ? repo.markAllNotificationsRead() : repo.markNotificationRead(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: [key, 'notifications'] }),
  });
}

export function useAttendanceRate(playerId: string, year: number) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'attendanceRate', playerId, year], queryFn: () => repo.getAttendanceRate(playerId, year), enabled: !!playerId });
}

// ---------- 成員與角色（第 2 批） ----------
export function useMembers(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'members'], queryFn: () => repo.listMembers(), enabled });
}

export function useTeamStaff(teamId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'teamStaff', teamId], queryFn: () => repo.listTeamStaff(teamId), enabled: !!teamId });
}

export function useStaffTeams(userId: string, enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'staffTeams', userId], queryFn: () => repo.listStaffTeams(userId), enabled: enabled && !!userId });
}

export function useChildRequests(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'childRequests'], queryFn: () => repo.listChildRequests(), enabled });
}

export function useTeamJoins(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'teamJoins'], queryFn: () => repo.listTeamJoins(), enabled });
}

/**
 * 成員、名單、綁定這類改動會影響很多畫面（我的球員、名單、首頁、成員清單），
 * 成功後把這個俱樂部的快取全部標為過期。
 */
export function useClubAction<V, R = unknown>(fn: (repo: ReturnType<typeof useRepo>, v: V) => Promise<R>) {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({ mutationFn: (v: V) => fn(repo, v), onSuccess: () => qc.invalidateQueries({ queryKey: [key] }) });
}
