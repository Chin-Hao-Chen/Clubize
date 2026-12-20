# 一人多角色與家長小孩 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 俱樂部身分改成權限三選一（admin/staff/member），球員本人與家長改由綁定判斷，教練能在球員頁綁定。

**Architecture:** 一支新 migration 搬資料、收緊身分檢查、新增綁定函式並關掉 `player_guardians` 直接寫入。App 端 `Role` 改三種，名單副標題由純函式組出「權限 · 關係」，球員頁加綁定區塊，首頁加「我的球員」。

**Tech Stack:** Supabase Postgres（RLS、security definer 函式）、Expo Router / React Native、Jest、bash+psql 權限測試。

**Spec:** `docs/superpowers/specs/2026-12-20-multi-role-guardians-design.md`

## Global Constraints
- `club_members.role`、`invites.role` 只允許 `'admin','staff','member'`；舊 `player`、`parent` 一律改 `member`。
- 所有新函式 `security definer set search_path = ''`，`revoke all ... from public, anon`，`grant execute ... to authenticated`。
- 只能綁「這位球員所屬俱樂部（`private.player_clubs`）的成員」。
- 文字四種語言（zh-Hant、en、fr、de）；中文為台灣繁體。`roles.member` 中文「成員」。
- 舊通知資料裡的 `role` 可能是 `player`／`parent`，顯示時當作 `member`。

## Review Focus
1. 舊版 App（模擬器尚未更新時）呼叫 `create_invite(...,'player')` → 應清楚報錯 `invalid role`，不寫入。（Task 1 測試）
2. 同一位成員重複被加為家長 → 不報錯、不重複。（Task 1 測試）
3. 把已有本人的球員改綁另一人 → 直接換掉，舊本人失去本人身分。（Task 1 測試）
4. 一位使用者已是同俱樂部另一位球員的本人 → 擋下 `already linked`。（Task 1 測試）
5. 名單裡家長有 3 個以上小孩 → 副標題列出全部名字，以「、」分隔。（Task 2 測試）

---

### Task 1: 資料庫 migration 與權限測試

**Files:**
- Create: `supabase/migrations/20261220000007_roles_guardians.sql`
- Create: `supabase/tests/permissions/checks_guardians.sh`
- Modify: `supabase/tests/permissions/run.sh`（先套用到 `20261220000006` 為止的 migration → 種子（保留舊身分，模擬正式資料）→ 再套用其餘 migration → 檢查；加跑 `checks_guardians.sh`）
- Modify: `checks.sh`、`checks_notifications.sh`：把 `'player'`、`'parent'` 改 `'member'`，join `C2NVT2` 預期 `member`。

**Interfaces — Produces:**
- `public.link_player_user(p_player_id uuid, p_user_id uuid) returns void`（`p_user_id` null＝解除）
- `public.add_guardian(p_player_id uuid, p_user_id uuid) returns void`
- `public.remove_guardian(p_player_id uuid, p_user_id uuid) returns void`（教練或本人）
- `public.unlink_me(p_player_id uuid) returns void`（清掉自己的本人綁定與家長綁定）
- `private.member_of_player_club(p_player uuid, p_user uuid) returns boolean`
- 錯誤字串：`not coach`、`not member`、`already linked`、`invalid role`

- [ ] **Step 1: 寫 `checks_guardians.sh`**（用 lib.sh 的 `t`；以種子裡 C3 的 a3（管理員）、s3（教練）、g3（原 parent，現 member）、a2（別俱樂部管理員）、x（外人）、PK／PB 球員）：
  - 搬遷：`t a3 member "select role from club_members where user_id='$G3'"`；b1 在 C1 為 `member`；a3 仍 `admin`、s3 仍 `staff`；`GKKD22` 邀請碼為 `member`。
  - `t a1 fail "select create_invite('$C1','player')"`、`set_member_role(...,'parent')` fail；`create_invite('$C1','member')` ok。
  - `s3` add_guardian(PK, A3) → `player_guardians` 多一筆；重複呼叫 ok 且仍 1 筆。
  - `g3`、`a2` 呼叫 add_guardian fail；add_guardian(PK, X)（非成員）fail。
  - 直接 `insert into player_guardians` / `delete` fail。
  - `s3` link_player_user(PK, S3) 後 `players.user_id` = S3；再 link 成 A3 → 換成 A3；把 A3 再綁同俱樂部另一位球員 → fail `already linked`；null 解除 ok。
  - `g3` remove_guardian(自己既有的小孩, G3) ok；`g3` remove_guardian(PK, A3) fail；`g3` unlink_me 後 g3 的家長筆數 0。
  - 家長出席：g3 能 `set_rsvp` 自己小孩、不能回覆非自己小孩（沿用 `checks_games.sh` 已有的呼叫格式）。
- [ ] **Step 2: 跑 `bash supabase/tests/permissions/run.sh`**，預期 checks_guardians 多項 FAIL（函式不存在、身分仍舊）。
- [ ] **Step 3: 寫 migration**：先 update 兩表的舊身分、換 check constraint；重建 `create_invite`、`set_member_role`（只改身分清單）；新函式；`drop policy guardians_insert, guardians_delete`；`already linked` 以函式檢查：同一 `p_user_id` 已是任何一位與此球員同俱樂部之球員的本人。`notify` 觸發器裡 `m.role in ('admin','staff')` 不需改。
- [ ] **Step 4: 再跑 run.sh**，預期全部 PASS（`fail=0`）。
- [ ] **Step 5: Commit**

### Task 2: App 身分型別、文字與名單副標題

**Files:**
- Modify: `src/lib/roles.ts`、`src/i18n/strings.ts`（四語 `roles.member`，移除 player/parent；新增 `links.*` 文字）、`src/lib/notification-text.ts`（舊 role 當 member）
- Create: `src/lib/relations.ts`
- Test: `src/lib/__tests__/roles.test.ts`、`src/lib/__tests__/relations.test.ts`、`src/lib/__tests__/notification-text.test.ts`

**Interfaces — Produces:**
- `type Role = 'admin' | 'staff' | 'member'`；`ROLES = ['admin','staff','member']`
- `memberRelations(userId: string, players: { id: string; name: string; user_id: string | null }[], guardians: { player_id: string; user_id: string }[]): { self: boolean; children: string[] }`
- `memberSubtitle(t: (k: string, v?: Record<string, string|number>) => string, roleLabel: string, title: string | null, rel: { self: boolean; children: string[] }): string`
  - 例：`'教練／職員 · Head coach · 球員 · 小明、小華的家長'`；無關係只回 `roleLabel`（staff 有 title 時加 title）。

- [ ] **Step 1: 改 roles.test**：`ROLES` 等於三種；`lookup('zh-Hant', roleKey('member'))` 為 `成員`；`canCoach('member')` false。寫 relations.test：本人＋兩個小孩組字、三個小孩以「、」分隔、無關係只有身分。notification-text.test：`role: 'parent'` 的舊通知顯示「成員」。
- [ ] **Step 2: `npx jest src/lib/__tests__`** 預期上述 FAIL。
- [ ] **Step 3: 實作** roles、strings、relations、notification-text。
- [ ] **Step 4: 再跑 jest** 預期 PASS；`npx tsc --noEmit` 會列出使用舊身分的頁面，Task 3 處理。
- [ ] **Step 5: Commit**

### Task 3: 畫面：名單、球員頁綁定、首頁我的球員

**Files:**
- Modify: `src/app/(tabs)/club.tsx`（讀取同俱樂部成員的 `players`（user_id 在成員中）與 `player_guardians`，副標題改用 `memberSubtitle`）
- Modify: `src/app/player/[id].tsx`（教練：「本人帳號」區塊＋選人、「家長」區塊列出與移除＋新增；本人或家長：「解除我的綁定」按鈕；選人清單＝目前俱樂部成員）
- Modify: `src/app/(tabs)/index.tsx`（「我的球員」區塊，列出 `data.mine`，點選到 `/player/[id]`；沒有則不顯示）
- Create: `src/lib/links.ts`：`linkPlayerUser`、`addGuardian`、`removeGuardian`、`unlinkMe` 薄包裝 `supabase.rpc`。

- [ ] **Step 1:** `npx tsc --noEmit` 與 `npx expo lint` 為基準，修完舊身分引用。
- [ ] **Step 2:** 實作三個畫面，沿用現有 `Section`、`Card`、`Segmented`、`ConfirmButton` 元件與 `run()` 錯誤處理模式。
- [ ] **Step 3:** `npx jest`、`npx tsc --noEmit`、`npx expo lint` 全過。
- [ ] **Step 4: Commit**

### Task 4: 完整驗證

- [ ] 權限測試全跑：`fail=0`。
- [ ] 把 migration 套到 Supabase（與先前 PR 相同方式），在 iPhone 模擬器走一遍：教練在球員頁加家長 → 名單顯示「成員 · X 的家長」→ 家長帳號首頁看到「我的球員」→ 回覆出席成功。
- [ ] 開 PR。
