# 連結球員後申請加入球隊 Implementation Plan

> **For agentic workers:** 使用 superpowers:executing-plans 逐項執行。

**Goal:** 空帳號 → 連結球員 → 申請加入球隊；有連結球員的人能回覆任何一隊的練習。
**Architecture:** 權限和名單規則都在資料庫函式；畫面用的規則放在 `src/lib` 的純函式；兩種請求在同一個待核准頁處理。
**Spec:** `docs/superpowers/specs/2026-12-26-link-then-join-team-design.md`

## Review Focus
- 外隊的人回覆「不來」後教練點名：不能算缺席。
- 外隊的人說會來、點名後改口：移出點名名單。
- 送出加入申請後被解除連結、離開俱樂部、或球隊封存：不能核准，可以拒絕。
- 沒有球隊的球員：球員頁打得開，不會出現「player not found」。
- 連按兩次「建立球員」：不會建立兩位本人。

### Task 1: 資料庫
- [x] 測試 `checks_join_team.sh`，加進 `run.sh`，先看它失敗
- [x] 遷移 `20261226000002_join_team.sql`：`club_teamless_players(p_club_id)`、`create_my_player(p_club_id, p_first_name, p_last_name, p_relation)`、`add_club_player(p_club_id, p_first_name, p_last_name, p_bats, p_throws)`、`request_player_link(p_club_id, p_player_id, p_relation)`、`team_join_requests` 與 `request_team_join`／`cancel_team_join`／`decide_team_join`、`set_rsvp`／`set_check_in`／`save_roll`／`player_attendance`

### Task 2: 資料層與規則
- [x] Repository（Fake 與 Supabase）：上面每個函式一個方法；`getPlayer`、`getMe`、`listClubPlayers` 包含沒有球隊的球員；`getAttendanceSummary` 與點名包含回覆會來的外隊球員
- [x] `src/lib/children.ts`：`sameName`；`src/lib/event-actions.ts`：`repliers`、`dropIns`；`src/lib/home-cards.ts`：沒有球隊的球員看下一場練習；`src/lib/schedule.ts`：`hasTeam`

### Task 3: 畫面
- [x] 我的球員、連結球員、球隊頁申請、待核准、行程、首頁、活動頁、教練新增球員；四種語言
- [x] 全部測試、lint、typecheck、權限測試、瀏覽器實際操作
