# 球隊縮寫 Implementation Plan

> **For agentic workers:** 使用 superpowers:executing-plans 逐項執行。

**Goal:** 管理員和該隊負責教練可以在球隊頁修改最多 3 個字的縮寫。
**Architecture:** 資料庫函式把關權限與格式；資料層加一個方法；球隊頁上方的卡片抽成元件並加編輯。
**Spec:** `docs/superpowers/specs/2026-12-25-team-short-name-design.md`

## Review Focus
- 不負責這隊的教練：看不到按鈕，資料庫也拒絕。
- 負責教練被降為成員：立刻失去權限。
- 只輸入空白：視為清空。
- 3 個中文字可以，4 個字拒絕。
- 直接更新 `teams`：拒絕。

### Task 1: 資料庫
- [x] 測試 `supabase/tests/permissions/checks_team_short_name.sh`，加進 `run.sh`，先看它失敗
- [x] 遷移 `20261225000001_team_short_name.sql`：`public.set_team_short_name(p_team_id uuid, p_short_name text) returns void`；`teams.short_name` 上限改為 3

### Task 2: 資料層與規則
- [x] 測試 `parseShortName(raw: string): { ok: true; value: string | null } | { ok: false }` 與 `canEditShortName(role, userId, headCoachIds): boolean`（`src/lib/team-short-name.ts`）
- [x] 測試並實作 `Repository.setTeamShortName(teamId: string, shortName: string | null): Promise<void>`（Fake 與 Supabase）

### Task 3: 畫面
- [x] 測試並實作 `src/components/team-header.tsx` 的 `TeamHeader({ team })`，球隊頁改用它；四種語言的字串
- [x] 全部測試、lint、typecheck、權限測試、瀏覽器實際操作
