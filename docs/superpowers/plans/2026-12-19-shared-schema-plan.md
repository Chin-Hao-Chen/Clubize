# 共享資料結構與 Clubize 地基 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Supabase「clubize」專案建好 Clubize 與聯賽 App 共用的完整資料結構（含權限），並把第 1 階段 App（登入、俱樂部、邀請、成員）重新放上乾淨的 main，加上繁體中文與「教練／職員」角色。

**Architecture:** 資料庫以 SQL migration 管理；所有表開 RLS，複雜寫入走 `security definer` RPC（`search_path=''`，權限判斷放 `private` schema）。App 沿用已關閉 PR #21 的程式（分支 `claude/phase-1-rebuild`），只做增量修改。畫面層不在本計畫內做球隊、行程、比賽，只把資料層備好。

**Tech Stack:** Expo SDK 58 / expo-router / TypeScript 6 / Supabase Postgres 17 / jest-expo / 本機 Postgres 16 權限測試（`supabase/tests/permissions`）。

**Spec:** [Clubize 共享資料結構設計](https://claude.ai/artifact/5BJuBCocarjeFRCesSoZ5L)（使用者 2026-12-19「全部確認」，第 7 節四項依建議採用）；第 1 階段 App 規格見 `docs/superpowers/specs/2026-12-19-clubize-design.md`（語言改為 zh-Hant/en/fr/de）。

## Global Constraints

- 介面語言四種：`zh-Hant`、`en`、`fr`、`de`；裝置語言為 `zh-*` 時用 `zh-Hant`，其他不支援的語言用 `en`。
- 俱樂部角色：`admin | staff | player | parent`；`staff` 可另填 `title`（≤ 40 字）。
- 球員每人一筆：`players` 沒有 `club_id`；隸屬只透過 `roster_memberships`。
- 轉隊：原俱樂部 14 天未回應即自動生效。
- 訪客俱樂部的認領：由建立它的俱樂部管理員核可。
- 聯賽主辦方：只能讀參賽俱樂部資料，只能審核「報名」與「官方賽結果」，不能直接改俱樂部資料。
- 所有登入者可讀球員姓名與成績；`player_private` 只給所屬俱樂部的 admin / staff。
- 官方賽必須有 `season_id`；排行與排名只算官方賽的正式記錄；成績只算每場的正式記錄一次。
- 會費、器材、場地借用、公告、推播不在本計畫。
- Supabase 只用 publishable key；secret / service_role 不進 repo。

## Review Focus

1. 球員被兩個俱樂部同時列入名單（轉隊未完成）時，兩邊權限是否都正確，不會讓第三方俱樂部讀到 `player_private`。
2. 訪客俱樂部被認領前後，原建立者對訪客球隊與球員的編輯權是否正確轉移。
3. 同一場比賽兩份記錄：非該隊的人不能寫入別隊的 `game_records` / `game_events`；未採用的記錄不進成績。
4. 聯賽主辦方嘗試直接 update 俱樂部、球員、比賽事件，一律失敗。
5. 轉隊 14 天自動生效在「查詢時」也成立（沒有排程也不會卡住）。

---

### Task 1: 把第 1 階段 App 放回乾淨的分支

**Files:** 從 `claude/phase-1-rebuild` 取回全部檔案到新分支 `claude/shared-schema`（以 `origin/main` 為基底）。

- [ ] 從 `origin/main` 開新分支，`git checkout claude/phase-1-rebuild -- .` 取回檔案，保留 main 的 README 內容併入。
- [ ] 執行 `npm ci && npx jest && npx tsc --noEmit && npx expo lint && bash supabase/tests/permissions/run.sh`。Expected：jest 15/15、權限 57/57、tsc 與 lint 無錯。
- [ ] Commit「Restore phase 1 app on fresh main」。

### Task 2: 繁體中文介面

**Files:** Modify `src/i18n/strings.ts`, `src/i18n/index.tsx`; Test `src/i18n/__tests__/strings.test.ts`。

**Interfaces:** Produces `type Lang = 'zh-Hant' | 'en' | 'fr' | 'de'`、`pickLanguage(deviceTags: string[]): Lang`。

- [ ] 寫失敗測試：`pickLanguage(['zh-Hant-TW'])==='zh-Hant'`、`pickLanguage(['zh-Hans-CN'])==='zh-Hant'`、`pickLanguage(['de-CH'])==='de'`、`pickLanguage(['ja-JP'])==='en'`；`zh-Hant` 字典的每個 key 都存在且非空（與 `en` 結構相同）。
- [ ] 實作：新增 `zh-Hant` 字典（台灣用語）、`languageNames['zh-Hant']='繁體中文'`，把語言判斷抽成 `pickLanguage`。
- [ ] 跑 jest、tsc。Commit。

### Task 3: 教練／職員角色（App 端）

**Files:** Modify `src/lib/roles.ts`, `src/i18n/strings.ts`, `src/app/(tabs)/club.tsx`, `src/app/invite/*`；Test `src/lib/__tests__/roles.test.ts`。

**Interfaces:** Produces `Role = 'admin'|'staff'|'player'|'parent'`、`canManage(role)`（僅 admin）、`canCoach(role)`（admin 或 staff）。

- [ ] 失敗測試：`ROLES` 含 `staff`；`canCoach('staff')===true`、`canCoach('player')===false`、`canManage('staff')===false`。
- [ ] 實作；成員列表顯示 `title`；管理員可編輯職員職稱（呼叫 Task 4 的 `set_member_title`）。四語字串補齊。
- [ ] jest、tsc、lint。Commit。

### Task 4: 資料庫 A：俱樂部、球隊、球員、轉隊、認領

**Files:** Create `supabase/migrations/20261219000002_people.sql`；Modify `supabase/tests/permissions/{seed.sql,checks.sh}`。

**Interfaces（Produces）：**
- `clubs` 加 `status text check (status in ('active','guest')) default 'active'`、`guest_of uuid references clubs`、`claim_code text unique`。
- `club_members.role` 加 `staff`；加 `title text check (char_length(title)<=40)`。
- 表：`teams(id, club_id, name, short_name, color, archived_at)`、`players(id, first_name, last_name, birth_year, bats, throws, user_id, created_by_club, merged_into)`、`player_private(player_id pk, birth_date, phone, email)`、`player_guardians(player_id, user_id)`、`roster_memberships(id, player_id, team_id, jersey_number, position, start_date, end_date)`、`transfer_requests(id, player_id, from_club, to_club, status, created_at, decided_at)`、`player_merge_requests(id, keep_player, drop_player, requested_by_club, status)`。
- helpers：`private.player_clubs(p_player uuid) returns setof uuid`（有效名單＝`end_date is null`，加上 pending 且已滿 14 天視為生效）、`private.can_coach(p_club)`、`private.manages_player(p_player)`。
- RPC：`set_member_title(club, user, title)`、`create_team(club, name, short_name, color)`、`add_player(team, first, last, birth_year, …) returns uuid`、`add_existing_player(team, player)`（他隊現役則建 `transfer_requests`）、`decide_transfer(request, approve bool)`、`create_guest_club(name, for_club) returns uuid`（回傳並產生 `claim_code`）、`request_claim(code)`、`approve_claim(guest_club)`（`guest_of` 的 admin 才能）、`request_player_merge(keep, drop)`、`approve_player_merge(id)`。

- [ ] 在 `checks.sh` 加失敗測試（約 40 項），至少涵蓋：他俱樂部 admin 讀 `player_private` 得 0；所有登入者讀得到 `players` 姓名；player 不能 `create_team`；staff 能 `add_player`、不能改角色；轉隊 pending 時原俱樂部讀得到、新俱樂部讀不到 `player_private`；把 `created_at` 改成 15 天前後新俱樂部讀得到；非 `guest_of` 的 admin `approve_claim` 失敗；認領後原建立者不能再改該訪客球隊；Review Focus 1、2、5。
- [ ] 跑 `run.sh`，Expected：新測試失敗（函式／表不存在）。
- [ ] 寫 migration，直到全部通過（含原 57 項）。Commit。

### Task 5: 資料庫 B：行程、出席、聯盟、比賽、成績

**Files:** Create `supabase/migrations/20261219000003_games.sql`；Modify 測試檔。

**Interfaces（Produces）：**
- `events(id, club_id, kind check in ('practice','game','other'), title, starts_at, ends_at, venue_id, cancelled_at, game_id)`、`event_teams(event_id, team_id)`、`attendance(event_id, player_id, rsvp check in ('yes','no','maybe'), reason, checked_in bool, updated_by, updated_at)`。
- `leagues(id, name, country)`、`seasons(id, league_id, name, year, rules jsonb)`、`divisions(id, season_id, name)`、`league_staff(league_id, user_id, role check in ('organizer','viewer'))`、`season_entries(season_id, division_id, team_id, status check in ('pending','approved','rejected'))`、`venues(id, name, address, club_id, league_id)`。
- `games(id, home_team_id, away_team_id, starts_at, venue_id, kind check in ('official','friendly'), season_id, league_id, status, home_score, away_score, official_record_id, review check in ('none','pending','approved','disputed'))`，約束：`kind='official'` 則 `season_id not null`。
- `game_records(id, game_id, team_id, scorer_user_id, status check in ('live','final'), locked_by, locked_at, unique(game_id, team_id))`、`game_lineups(id, record_id, side, player_id, batting_order, position, is_starter, entered_at_seq)`、`game_events(id, record_id, seq, inning, half, type, payload, created_by, unique(record_id, seq))`、`player_game_stats(game_id, player_id, batting jsonb, pitching jsonb, fielding jsonb, primary key(game_id, player_id))`。
- RPC：`set_rsvp(event, player, rsvp, reason)`（本人、家長、staff）、`set_check_in(event, player, bool)`（staff）、`find_or_create_game(home, away, starts_at, kind, season, league) returns uuid`（同日同兩隊回傳既有場次）、`start_record(game, team) returns uuid`、`take_over_record(record)`、`append_events(record, events jsonb)`（seq 衝突以伺服器為準，回傳已存的最大 seq）、`finalize_record(record, line_score jsonb, stats jsonb)`、`submit_entry(season, division, team)`、`review_entry(entry, approve)`（organizer）、`choose_official_record(game, record)`（官方賽限 organizer；友誼賽兩隊 admin 都選同一份才生效）。比分不同時 `review='disputed'`。
- view：`player_season_stats`、`player_career_stats`（只加總 `games.official_record_id` 對應的 `player_game_stats`）。

- [ ] 失敗測試（約 40 項）：家長可替自己小孩 `set_rsvp`、不能替別人；player 不能 `set_check_in`；他隊的人 `append_events` 失敗；organizer `update clubs` / `update players` / `insert game_events` 全部 0 列或失敗；organizer 能 `review_entry`、`choose_official_record`；`kind='official'` 無 season 失敗；兩隊各記一份後，`player_career_stats` 只算一次；未採用記錄不進統計；`find_or_create_game` 第二次回傳同一 id。
- [ ] 跑 `run.sh` Expected 失敗 → 寫 migration → 全綠。Commit。

### Task 6: 套用到 Supabase 並產生型別

**Files:** Create `src/lib/database.types.ts`。

- [ ] 用 Supabase MCP `apply_migration` 依序套用 000002、000003 到 `rcrveclehjkihjkdqgjh`（000001 已存在）。
- [ ] `get_advisors(security)`：Expected 只剩已知的 SECURITY DEFINER 與 leaked-password 警告，沒有「RLS 未開啟」。
- [ ] `generate_typescript_types` 寫入 `src/lib/database.types.ts`，`npx tsc --noEmit` 通過。Commit。

### Task 7: 收尾

- [ ] 全部檢查：jest、權限測試、tsc、lint、`npx expo export --platform ios`。
- [ ] 最終 review（最強模型），Critical/Important 以 RED→GREEN 修正。
- [ ] 推分支、開 PR（標題「共享資料結構與 Clubize 地基」），訂閱 PR。
- [ ] 合併後依專案規則：Remote Control 到 `/Users/chinhao/Claude Project`，clone/pull、`npm install`、`npx expo start --ios`，在模擬器手動走一次：登入、建俱樂部、邀請、第二帳號加入、改成 staff 並填職稱、切換四種語言。
