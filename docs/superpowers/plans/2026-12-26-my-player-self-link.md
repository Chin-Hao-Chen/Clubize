# 「我的球員」：球員本人與新增小孩 Implementation Plan

> **For agentic workers:** 使用 superpowers:executing-plans 逐項執行。

**Goal:** 「我的球員」底下有「球員本人」和「新增小孩」兩個按鈕，都從全俱樂部名單選，教練核准後綁定。
**Architecture:** `child_link_requests` 加 `relation`（`self`／`guardian`）；同一個申請畫面用參數切換；資料庫函式把關。
**Spec:** `docs/superpowers/specs/2026-12-26-my-player-self-link-design.md`

## Review Focus
- 申請後、核准前，球員被別人綁定：核准失敗，不蓋掉原綁定。
- 同一位使用者已是家長再申請本人：可以，家長綁定保留。
- 舊版 App 用四個參數呼叫：仍當作小孩。
- 同一位球員在多隊：名單只列一次。
- 連按兩次送出：只有一筆申請。

### Task 1: 資料庫
- [x] 測試 `supabase/tests/permissions/checks_self_link.sh`，加進 `run.sh`，先看它失敗
- [x] 遷移 `20261226000001_self_link_requests.sql`：`request_child_link(p_team_id, p_player_id, p_first_name, p_last_name, p_relation text default 'guardian')`；`decide_child_link` 依 `relation` 綁定。錯誤：`player taken`、`already player`、`self pending`

### Task 2: 資料層與規則
- [x] `ChildRequest.relation: LinkRelation`（`'self' | 'guardian'`）、`requestChildLink(teamId, pick, relation)`、`listClubPlayers(): Promise<Player[]>`（Fake 與 Supabase）
- [x] `src/lib/children.ts`：`canAddSelf(me, requests): boolean`、`playerOptions(players, me, relation, query): { player: Player; linked: boolean }[]`；`childRequestInput` 從名單選時用該球員的球隊

### Task 3: 畫面
- [x] 「我」頁兩個按鈕與標示、`/add-child?as=self`、待核准頁文字；四種語言
- [x] 全部測試、lint、typecheck、權限測試、瀏覽器實際操作
