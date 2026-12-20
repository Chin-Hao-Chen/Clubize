# Clubize 比賽紀錄 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 俱樂部能建立球隊與球員、記錄友誼賽、即時觀看、看總結與球員數據。
**Architecture:** 計分引擎（純 TS）從 baseball-league-app 搬入並補測試；畫面元件照搬再改接 Clubize 的資料表（game_records / append_events）。
**Tech Stack:** Expo 58、expo-router、Supabase、jest-expo。
**Spec:** `docs/superpowers/specs/2026-12-20-game-records-design.md`

## Global Constraints
- 所有 UI 字串四種語言（zh-Hant、en、fr、de）；鍵在 `src/i18n/strings.ts`，測試會檢查鍵一致。
- RPC 一律 `security definer set search_path = ''`，權限走 `private.*`。
- 不放 secret key；只用 publishable key。
- 計分規則與 baseball-league-app 的引擎結果一致。

## Review Focus
1. 離線時連按多次再上一步：佇列與伺服器序號一致、不重複。
2. 接手記分後，原記分員送事件被拒並顯示「記分權已被接手」。
3. 外部對手（無名單）時，數據只算我方球員，finalize 不因對手 id 被拒。
4. 非記分員／非教練呼叫 set_record_setup、undo_events 被拒。
5. 有事件後不能再改 setup。

### Task 1: 資料庫 migration 0005 + 權限測試
**Files:** Create `supabase/migrations/20261220000001_record_setup.sql`, `supabase/tests/permissions/checks_scoring.sh`; Modify `supabase/tests/permissions/run.sh`.
**Produces:** `set_record_setup(p_record_id uuid, p_setup jsonb, p_lineup jsonb) returns void`（p_lineup = [{player_id, side, batting_order, position, is_starter}]）；`undo_events(p_record_id uuid, p_from_seq int) returns int`（回傳剩下最大序號）；`game_records.setup jsonb`。
- [ ] 先寫 checks：記分員可設 setup；非記分員、他俱樂部、已有事件、final 記錄被拒；lineup 含非本隊名單球員被拒；undo 只有記分員、只刪 ≥ seq。
- [ ] 跑 → FAIL；寫 migration；跑 → PASS；套用到 Supabase；commit。

### Task 2: 計分引擎搬入
**Files:** Create `src/lib/scoring/{engine,rules,stats}.ts`（來源 baseball-league-app 1b8f43a），`src/lib/scoring/__tests__/engine.test.ts`, `stats.test.ts`。
- [ ] 測試：保送擠壘得分、全壘打清壘、三出局換局、後攻領先時最後一局下半不打、再見分結束、勝投／敗投／救援判定、ip()/avg/era 格式。
- [ ] 搬入、跑測試 PASS、commit。

### Task 3: 球隊與球員畫面
**Files:** Create `src/app/team/[id].tsx`, `src/app/team/new.tsx`, `src/lib/teams.ts`；Modify `src/app/(tabs)/club.tsx`、`_layout.tsx`、strings。
**Produces:** `useTeams(clubId)`, `loadRoster(teamId): RosterPlayer[]`（effective_rosters + players + 背號／守位）。
- [ ] 俱樂部頁加「球隊」區塊；教練可建立球隊、新增球員（create_team / add_player，然後更新 roster_memberships.position）。

### Task 4: 比賽資料層
**Files:** Create `src/lib/scoring/data.ts`（改寫自 league app：`loadRecordContext(gameId, teamId)`, `useScorer`, `useGameFeed`, `playerLabel`）、`src/lib/scoring/queue.ts` + 測試（applyOps 純函式）。
- [ ] 測試 applyOps：ins/del 順序、del 未送出 ins 直接移除。
- [ ] useScorer 以 `append_events`、`undo_events` 上傳；錯誤 'not scorer' → syncError 'takenOver'。

### Task 5: 比賽頁（列表、建立、賽前、記分、觀看、總結）
**Files:** Modify `src/app/(tabs)/games.tsx`；Create `src/app/game/new.tsx`, `src/app/game/[id].tsx`, `src/components/scoring/{board,lineup-setup,scorer,play-log,summary}.tsx`。
- [ ] 列表分進行中／預定／已結束；建立比賽（find_or_create_game friendly；外部對手 create_guest_club + create_team）；賽前用 set_record_setup；記分用 Scorer；觀看用 useGameFeed；完成時 finalize_record（stats 只給我方球員）＋ choose_official_record。

### Task 6: 球員數據頁
**Files:** Create `src/app/player/[id].tsx`；從 player_record_stats 加總本季／生涯。

### Task 7: 收尾
- [ ] jest、tsc、lint、expo export ios、權限測試全過；開 PR。
