import type { Announcement } from '@/lib/announcements';
import type { EventRow, Rsvp } from '@/lib/events';

import type { Attendance, AttendanceSummary, ClubEvent, EventKind, Post, RsvpStatus } from './types';

/** 資料庫的活動列 → App 的活動。 */
export function toClubEvent(row: EventRow): ClubEvent {
  return {
    id: row.id,
    clubId: row.club_id,
    teamIds: row.event_teams.map((t) => t.team_id),
    kind: row.kind,
    title: row.title,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    meetAt: row.meet_at ?? null,
    meetPoint: row.meet_point ?? null,
    venue: row.venue,
    gameId: row.game_id,
    game: row.game
      ? {
          status: row.game.status,
          kind: row.game.kind,
          competition: row.game.competition,
          homeTeamId: row.game.home_team_id,
          awayTeamId: row.game.away_team_id,
          homeName: row.game.home?.name ?? null,
          awayName: row.game.away?.name ?? null,
        }
      : null,
    cancelled: row.cancelled_at !== null,
    notes: row.notes ?? null,
  };
}

const TO_STATUS: Record<Rsvp, RsvpStatus> = { yes: 'going', no: 'absent', maybe: 'maybe' };
const TO_RSVP: Record<RsvpStatus, Rsvp> = { going: 'yes', absent: 'no', maybe: 'maybe' };

export const rsvpToStatus = (r: Rsvp | null): RsvpStatus | null => (r ? TO_STATUS[r] : null);
export const statusToRsvp = (s: RsvpStatus): Rsvp => TO_RSVP[s];

/** 出席統計：只算名單上的球員，沒回覆的算 noReply。 */
export function summarize(rows: Attendance[], rosterIds: string[]): AttendanceSummary {
  const byPlayer = new Map(rows.map((r) => [r.playerId, r.status]));
  const out: AttendanceSummary = { going: 0, absent: 0, maybe: 0, noReply: 0, total: rosterIds.length };
  for (const id of rosterIds) {
    const s = byPlayer.get(id);
    if (s) out[s] += 1;
    else out.noReply += 1;
  }
  return out;
}

/** 點名名單：活動球隊上的球員；練習再加上回覆會來（或已經點到）的其他人。 */
export function attendingIds(kind: EventKind, rosterIds: string[], rows: Attendance[]): string[] {
  const others = kind === 'practice' ? rows.filter((r) => r.status === 'going' || r.checkedIn).map((r) => r.playerId) : [];
  return [...new Set([...rosterIds, ...others])];
}

/** 資料庫的公告 → App 的公告；imageUrl 由呼叫端先取好（簽名網址）。 */
export function toPost(a: Announcement, imageUrl: string | null): Post {
  return {
    id: a.id,
    clubId: a.club_id,
    title: a.title,
    body: a.body,
    pinned: a.pinned,
    imagePath: a.image_path,
    imageUrl,
    teamIds: a.announcement_teams.map((t) => t.team_id),
    createdAt: a.created_at,
    authorId: a.author_id,
    needsAck: a.needs_ack,
  };
}
