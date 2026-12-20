# Clubize 行事曆、出席與公告 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 教練排活動（可每週重複）、球員／家長回覆出席、教練點名、球員頁出席率、公告與首頁提醒。
**Architecture:** 沿用既有 `events`／`event_teams`／`attendance` 與 `set_rsvp`；新遷移加欄位、公告表與 RPC。純函式（重複日期、月曆格、出席率）放 `src/lib/calendar.ts` 並寫 jest 測試；畫面照既有 `ui.tsx` 元件與 `useLoad`。
**Tech Stack:** Expo 58、expo-router、Supabase、jest-expo、`@expo/ui/community/datetime-picker`（網頁版退回文字欄位）。
**Spec:** `docs/superpowers/specs/2026-12-20-calendar-announcements-design.md`

## Global Constraints
- 所有 UI 字串四種語言（en、fr、de、zh-Hant），鍵一致（既有測試會檢查）。
- RPC 一律 `security definer set search_path = ''`，權限走 `private.can_coach` / `private.is_member`；revoke public/anon、grant authenticated。
- 重複最多 52 次；備註 ≤1000 字；公告標題 1–80、內容 ≤4000 字。
- 出席率只算 `kind='practice'`、未取消、`roll_taken_at` 不為空的活動，依手機所在年份算本季。

## Review Focus
1. 跨月／跨年的每週重複（12/28 起每週到 1/20）日期正確、保留當地時間（跨夏令時間仍是同一個鐘點）→ Task 2 測試。
2. 家長有兩個小孩在同一活動：兩列各自回覆 → Task 4 用 `myPlayers` 回傳多筆。
3. 點名後有人轉隊：出席率仍以點名當下的名單計 → Task 1 checks（save_roll 寫入全部名單）。
4. 非教練呼叫 create_events / save_roll / 公告寫入被拒；他俱樂部教練被拒 → Task 1 checks。
5. 取消的活動不列入「待回覆」也不算出席率 → Task 1 view 條件＋Task 5 查詢條件。

### Task 1: 資料庫遷移＋權限測試
**Files:** Create `supabase/migrations/20261220000002_calendar.sql`, `supabase/tests/permissions/checks_calendar.sh`; Modify `run.sh`.
**Produces:**
- `events.notes text`, `events.series_id uuid`, `events.roll_taken_at timestamptz`
- `create_events(p_club_id uuid, p_kind text, p_title text, p_team_ids uuid[], p_starts timestamptz[], p_minutes int, p_venue_id uuid, p_notes text) returns uuid[]`（>1 筆時共用 series_id；球隊須屬於該俱樂部）
- `update_event(p_event_id uuid, p_kind text, p_title text, p_team_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz, p_venue_id uuid, p_notes text) returns void`
- `set_event_cancelled(p_event_id uuid, p_cancelled boolean) returns void`
- `save_roll(p_event_id uuid, p_present uuid[]) returns void`：活動球隊目前名單每人 upsert `checked_in`；設 `roll_taken_at = now()`
- `add_venue(p_club_id uuid, p_name text) returns uuid`
- `announcements(id, club_id, author_id, title, body, pinned, created_at, updated_at)`、`announcement_teams(announcement_id, team_id)`；`save_announcement(p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[]) returns uuid`（p_id null＝新增）；刪除走 RLS（教練）
- `club_members.announcements_seen_at timestamptz`；`mark_announcements_seen(p_club_id uuid) returns void`
- view `player_attendance(player_id, year, expected, present)`（security_invoker）
- [ ] 先寫 checks：s3 create_events 2 筆共用 series；g3／a2 被拒；他俱樂部球隊被拒；53 筆被拒；update_event 換球隊；set_event_cancelled；save_roll 只 s3 可、寫入整隊名單、roll_taken_at 有值；g3 讀 player_attendance；公告 s3 可新增、g3 被拒、x 讀不到；mark_announcements_seen 更新自己那列。
- [ ] 跑 → FAIL；寫遷移；跑 → PASS；套用到 Supabase；commit。

### Task 2: 行事曆純函式
**Files:** Create `src/lib/calendar.ts`, `src/lib/__tests__/calendar.test.ts`.
**Produces:** `weeklyDates(first: Date, until: Date | null, max = 52): Date[]`；`monthGrid(year: number, month: number, weekStartsOn = 1): (Date | null)[][]`；`dayKey(d: Date): string`（本地 YYYY-MM-DD）；`attendanceRate(expected: number, present: number): number | null`（0–100 四捨五入，expected 0 → null）。
- [ ] 測試：12/28 起到 1/20 → 4 筆、時分不變；until 早於 first → 只有 first；超過 52 截斷；2027-02 月曆第一列以週一開始且前面補 null；rate(0,0)=null、rate(3,2)=67。
- [ ] 實作、PASS、commit。

### Task 3: 行事曆分頁＋新增／編輯活動
**Files:** Create `src/lib/events.ts`（`loadEvents(clubId, from, to)`、`loadMyPlayers(userId, clubId)`）、`src/components/month-calendar.tsx`、`src/components/date-time-field.tsx`、`src/app/event/edit.tsx`；Modify `src/app/(tabs)/calendar.tsx`、`src/app/_layout.tsx`、strings。
- [ ] 月曆＋列表＋教練「新增活動」；編輯頁（id 參數有值＝編輯），新增時可選每週重複直到某天。

### Task 4: 活動頁（回覆、統計、點名）
**Files:** Create `src/app/event/[id].tsx`.
- [ ] 我的球員各一列出席／請假（請假填原因 → set_rsvp）；教練統計與名單、點名模式（save_roll）、編輯、取消／恢復、刪除。

### Task 5: 公告＋首頁
**Files:** Create `src/lib/announcements.ts`、`src/app/announcements.tsx`、`src/app/announcement/edit.tsx`；Modify `src/app/(tabs)/index.tsx`。
- [ ] 首頁：未讀數、置頂與最新 3 則、待回覆（未來 14 天、未取消、我的球員未回覆）；列表頁開啟時 mark_announcements_seen；教練可新增／編輯／刪除／置頂。

### Task 6: 球員頁出席率
**Files:** Modify `src/app/player/[id].tsx`.
- [ ] 讀 player_attendance 本年度，顯示「實到／應到（%）」。

### Task 7: 收尾
- [ ] jest、tsc、lint、權限測試全過；開 PR。
