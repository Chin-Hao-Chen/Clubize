import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepo } from './DataProvider';
import type { EventScope, PostFilter } from './repository';
import type { AbsenceReason, ApproveOptions, ChildRequestInput, EventInput, JudoGradeRecord, JudoProfile, PlayerInput, PostInput, RsvpStatus, SportId, StaffRole, TeamInput } from './types';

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

export function useTeams(opts: { includeArchived?: boolean } = {}) {
  const repo = useRepo();
  const all = !!opts.includeArchived;
  return useQuery({ queryKey: [useKey(), 'teams', all], queryFn: () => repo.listTeams({ includeArchived: all }) });
}

export function useTeam(teamId: string) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'team', teamId], queryFn: () => repo.getTeam(teamId), enabled: !!teamId });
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
  return useQuery({ queryKey: [useKey(), 'event', eventId], queryFn: () => repo.getEvent(eventId), enabled: !!eventId });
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
  return useQuery({ queryKey: [useKey(), 'post', postId], queryFn: () => repo.getPost(postId), enabled: !!postId });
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

/** Everything that lists events or posts, after a coach or admin changed one. */
function useInvalidateContent() {
  const qc = useQueryClient();
  const key = useKey();
  return (what: 'event' | 'post', id?: string) => {
    qc.invalidateQueries({ queryKey: [key, what === 'event' ? 'events' : 'posts'] });
    if (id) qc.invalidateQueries({ queryKey: [key, what, id] });
  };
}

export function useSaveEvent() {
  const repo = useRepo();
  const invalidate = useInvalidateContent();
  return useMutation({
    mutationFn: (v: { id?: string; input: EventInput }) =>
      v.id ? repo.updateEvent(v.id, v.input).then(() => v.id!) : repo.createEvent(v.input),
    onSuccess: (id) => invalidate('event', id),
  });
}

export function useEventStatus() {
  const repo = useRepo();
  const invalidate = useInvalidateContent();
  return useMutation({
    mutationFn: (v: { id: string; status: 'scheduled' | 'cancelled' }) => repo.setEventStatus(v.id, v.status),
    onSuccess: (_d, v) => invalidate('event', v.id),
  });
}

export function useDeleteEvent() {
  const repo = useRepo();
  const invalidate = useInvalidateContent();
  return useMutation({
    mutationFn: (id: string) => repo.deleteEvent(id),
    onSuccess: () => invalidate('event'),
  });
}

export function useSavePost() {
  const repo = useRepo();
  const invalidate = useInvalidateContent();
  return useMutation({
    mutationFn: (v: { id?: string; input: PostInput }) =>
      v.id ? repo.updatePost(v.id, v.input).then(() => v.id!) : repo.createPost(v.input),
    onSuccess: (id) => invalidate('post', id),
  });
}

export function useDeletePost() {
  const repo = useRepo();
  const invalidate = useInvalidateContent();
  return useMutation({
    mutationFn: (id: string) => repo.deletePost(id),
    onSuccess: () => invalidate('post'),
  });
}

export function useJoinRequests(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'joinRequests'], queryFn: () => repo.listJoinRequests(), enabled });
}

export function useDecideJoin() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { id: string; approve: true; options: ApproveOptions } | { id: string; approve: false; note: string | null }) =>
      v.approve ? repo.approveJoin(v.id, v.options) : repo.rejectJoin(v.id, v.note),
    onSuccess: () => {
      // Approving can add a coach, a club admin, a parent or a player: refresh every list that shows them.
      for (const k of ['joinRequests', 'players', 'teams', 'team', 'teamStaff', 'people', 'staffCandidates']) {
        qc.invalidateQueries({ queryKey: [key, k] });
      }
    },
  });
}

/** The user's own child requests that wait for the club. */
export function useMyChildRequests(enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'myChildRequests'], queryFn: () => repo.listMyChildRequests(), enabled });
}

/** Ask to add a child, or withdraw a waiting request. */
export function useChildRequestActions() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  const done = () => {
    qc.invalidateQueries({ queryKey: [key, 'myChildRequests'] });
    qc.invalidateQueries({ queryKey: [key, 'me'] });
  };
  return {
    request: useMutation({ mutationFn: (i: ChildRequestInput) => repo.requestChild(i), onSuccess: done }),
    cancel: useMutation({ mutationFn: (id: string) => repo.cancelJoinRequest(id), onSuccess: done }),
  };
}

/** What the signed-in user may create: club admins anything, coaches their teams. */
export function usePermissions() {
  const me = useMe();
  const staffTeamIds = me.data?.staffTeamIds ?? [];
  const isClubAdmin = !!me.data?.isClubAdmin;
  return {
    loading: me.isLoading,
    isMember: me.data?.access === 'member',
    isClubAdmin,
    staffTeamIds,
    canCreate: isClubAdmin || staffTeamIds.length > 0,
    canEditTeam: (teamId: string | null) => isClubAdmin || (teamId !== null && staffTeamIds.includes(teamId)),
    canApprove: isClubAdmin || staffTeamIds.length > 0,
  };
}

/** Coaches and club admins change a player's name, number, position or bats/throws. */
export function useSavePlayer() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { playerId: string; input: PlayerInput }) => repo.savePlayer(v.playerId, v.input),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [key, 'player', v.playerId] });
      qc.invalidateQueries({ queryKey: [key, 'players'] });
      qc.invalidateQueries({ queryKey: [key, 'me'] });
      qc.invalidateQueries({ queryKey: [key, 'people'] });
    },
  });
}

/** Profile photo changes: refresh the player, rosters and the signed-in user's own data. */
export function usePhotoActions() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  const refresh = (playerId?: string) => {
    if (playerId) qc.invalidateQueries({ queryKey: [key, 'player', playerId] });
    qc.invalidateQueries({ queryKey: [key, 'players'] });
    qc.invalidateQueries({ queryKey: [key, 'me'] });
  };
  return useMutation({
    mutationFn: (
      v:
        | { kind: 'set'; playerId: string; uri: string }
        | { kind: 'decide'; playerId: string; approve: boolean }
        | { kind: 'remove'; playerId: string }
        | { kind: 'mine'; uri: string | null },
    ) => {
      if (v.kind === 'set') return repo.setPlayerPhoto(v.playerId, v.uri);
      if (v.kind === 'decide') return repo.decidePlayerPhoto(v.playerId, v.approve);
      if (v.kind === 'remove') return repo.removePlayerPhoto(v.playerId);
      return repo.setMyAvatar(v.uri);
    },
    onSuccess: (_d, v) => refresh('playerId' in v ? v.playerId : undefined),
  });
}

// ── Judo module ─────────────────────────────────────────────────────────────

export function useJudoProgressList(teamId: string, enabled: boolean) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'judo', 'progress', 'team', teamId], queryFn: () => repo.listJudoProgress(teamId), enabled });
}

export function useJudoProgress(playerId: string, enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'judo', 'progress', 'player', playerId], queryFn: () => repo.getJudoProgress(playerId), enabled });
}

export function useJudoGrades(playerId: string, enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'judo', 'grades', playerId], queryFn: () => repo.listJudoGrades(playerId), enabled });
}

export function useJudoProfile(playerId: string, enabled = true) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'judo', 'profile', playerId], queryFn: () => repo.getJudoProfile(playerId), enabled });
}

export function useJudoActions() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: (v: { kind: 'grade'; playerId: string; record: JudoGradeRecord } | { kind: 'profile'; playerId: string; profile: JudoProfile }) =>
      v.kind === 'grade' ? repo.addJudoGrade(v.playerId, v.record) : repo.saveJudoProfile(v.playerId, v.profile),
    onSuccess: () => qc.invalidateQueries({ queryKey: [key, 'judo'] }),
  });
}

// ── Team management (club admins) ───────────────────────────────────────────

export function useTeamStaff(teamId: string | null | undefined) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'teamStaff', teamId], queryFn: () => repo.listTeamStaff(teamId!), enabled: !!teamId });
}

export function useStaffCandidates(enabled: boolean) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'staffCandidates'], queryFn: () => repo.listStaffCandidates(), enabled });
}

export type TeamAction =
  | { kind: 'save'; teamId: string | null; input: TeamInput }
  | { kind: 'archive'; teamId: string; archived: boolean }
  | { kind: 'order'; teamIds: string[] }
  | { kind: 'staff'; teamId: string; userId: string; role: StaffRole | null }
  | { kind: 'move'; playerIds: string[]; teamId: string }
  | { kind: 'season'; teamId: string; season: number; movePlayers: boolean; archiveOld: boolean }
  | { kind: 'sports'; sports: SportId[] };

/** Every team change; returns the team id for save and season. */
export function useTeamAdmin() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: async (a: TeamAction): Promise<string | void> => {
      switch (a.kind) {
        case 'save': return repo.saveTeam(a.teamId, a.input);
        case 'archive': return repo.setTeamArchived(a.teamId, a.archived);
        case 'order': return repo.setTeamOrder(a.teamIds);
        case 'staff': return repo.setTeamStaff(a.teamId, a.userId, a.role);
        case 'move': return repo.movePlayers(a.playerIds, a.teamId);
        case 'season': return repo.startNewSeason(a.teamId, { season: a.season, movePlayers: a.movePlayers, archiveOld: a.archiveOld });
        case 'sports': return repo.setClubSports(a.sports);
      }
    },
    onSuccess: () => {
      for (const k of ['teams', 'team', 'teamStaff', 'players', 'player', 'me', 'club', 'judo']) qc.invalidateQueries({ queryKey: [key, k] });
    },
  });
}

// ── Members and their roles (club admins) ───────────────────────────────────

export function useClubPeople(enabled: boolean) {
  const repo = useRepo();
  return useQuery({ queryKey: [useKey(), 'people'], queryFn: () => repo.listClubPeople(), enabled });
}

export type RoleAction =
  | { kind: 'admin'; userId: string; admin: boolean }
  | { kind: 'staff'; userId: string; teamId: string; role: StaffRole | null }
  | { kind: 'parent'; userId: string; playerId: string; linked: boolean }
  | { kind: 'player'; userId: string; playerId: string; linked: boolean };

/** Adds or removes one role of one person. Other roles of that person stay. */
export function useRoleAdmin() {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = useKey();
  return useMutation({
    mutationFn: async (a: RoleAction): Promise<void> => {
      switch (a.kind) {
        case 'admin': return repo.setClubAdmin(a.userId, a.admin);
        case 'staff': return repo.setTeamStaff(a.teamId, a.userId, a.role);
        case 'parent': return repo.setGuardian(a.playerId, a.userId, a.linked);
        case 'player': return repo.setPlayerAccount(a.playerId, a.linked ? a.userId : null);
      }
    },
    onSuccess: () => {
      for (const k of ['people', 'staffCandidates', 'teams', 'team', 'teamStaff', 'players', 'player', 'me']) qc.invalidateQueries({ queryKey: [key, k] });
    },
  });
}
