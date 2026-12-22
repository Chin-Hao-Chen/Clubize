# 新帳號一律以「成員」加入 Implementation Plan

> **For agentic workers:** 使用 superpowers:executing-plans 逐項執行。

**Goal:** 邀請一律給成員身分，教練/職員可調整成員與教練/職員，並能從成員頁指派球隊。
**Architecture:** 新 migration 重寫三個既有函式並收緊 `invites.role`；App 依 `memberActions` 顯示可用操作。
**Spec:** `docs/superpowers/specs/2026-12-23-join-as-member-design.md`

## Review Focus
- 舊版 App 送 `create_invite(club,'admin')`：成功，但邀請是 `member`。
- 已發出的管理員/教練邀請：加入後是 `member`。
- 教練改管理員或指派管理員：資料庫擋下。
- 別俱樂部的教練：不能改這個俱樂部的人。
- 降為成員：自動不再負責任何球隊。

### Task 1: 資料庫
- Create `supabase/migrations/20261223000001_join_as_member.sql`；Test `supabase/tests/permissions/checks_join_as_member.sh`、`checks_team_staff.sh`
- [ ] 先寫檢查並看到失敗 → 寫 migration → `run.sh` 全過

### Task 2: 權限判斷與資料層
- `memberActions(...)` 增加 `roleOptions: Role[]`、`canAssignTeams: boolean`
- `Repository.listStaffTeams(userId: string): Promise<string[]>`；`useStaffTeams(userId, enabled)`
- [ ] `memberActions.test.ts`、`repositoryContract.test.ts` 先失敗再通過

### Task 3: 畫面
- `club-invites.tsx` 拿掉身分選擇；`members/[id].tsx` 用 `roleOptions` 並加「負責球隊」；`TeamCoaches` 開放給教練/職員；四種語言字串
- [ ] typecheck、lint、jest 全過，實際開 App 走一遍
