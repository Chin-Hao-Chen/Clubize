# 以舊版為底整合：第 2 批「角色與小孩」實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 管理員與教練能管理成員、角色、球隊名單與每隊負責教練；家長能送出「新增小孩」請求由教練核准；本人或家長能自行解除綁定；任何人能刪除自己的帳號。

**Architecture:** 沿用第 1 批的 `ClubRepository` ＋ react-query ＋ 舊版元件。資料庫加三個遷移：`team_staff`（顯示用）、`child_link_requests`（新增小孩請求）、`delete_my_account()`；其餘沿用新版已有的 RPC（`set_member_role`、`set_member_title`、`remove_member`、`link_player_user`、`add_guardian`、`remove_guardian`、`unlink_me`、`add_player`、`add_existing_player`、`update_roster_entry`、`end_roster_entry`、`club_member_links`）。

**Tech Stack:** 同第 1 批（Expo SDK 58、Expo Router、TypeScript、i18next、react-query、Supabase `yzvrdgnszqrhqtdwnzei`、Jest、`supabase/tests/permissions/run.sh`）。

**Spec:** `docs/superpowers/specs/2026-12-21-legacy-base-integration-design.md`（7.2、7.3、7.4、7.7 第 2 批）；第 1 批決定見 `/mnt/project-files/clubize/docs/batch1-decisions.md`。

## Global Constraints

- 權限以俱樂部層級為準（admin／staff／member）；`team_staff` 只作顯示與首頁教練卡，**不得**用來放寬任何權限。
- 權限只能收緊不能放寬；每個新遷移都要在 `supabase/tests/permissions` 有對應檢查，`run.sh` 全過。
- 新增小孩：家長先從球隊名單選，名單上沒有才手動輸入姓名；兩種都要教練或管理員核准。核准「選既有球員」→ `add_guardian`；核准「新小孩」→ 建立球員＋名單＋綁定家長（同一個交易）。
- 刪除帳號：唯一管理員不能刪（先轉交管理員），其餘情況刪除會員資格、家長綁定、解除本人球員綁定、刪 profile 與 auth 帳號；球員資料本身保留給球隊。
- 繁中為預設，所有新文字四種語言都要有（zh-Hant、en、fr、de）。
- 只用 Expo Go 內建原生模組。
- TDD：每個 task 先寫會失敗的測試。
- 分支：從 `claude/legacy-base-integration` 開工作分支，PR 合回 `claude/legacy-base-integration`，不合進 `main`。
- 套用到正式資料庫前先問使用者；遷移不寫 `drop`（Supabase 會跳確認），需要改規則時用 `alter policy`／`create or replace`。

## Review Focus

1. 同一位家長對同一個小孩重複送請求、或小孩已經綁定了還送：資料庫拒絕或回傳既有請求，不產生重複綁定（Task 2 權限檢查）。
2. 核准「新小孩」時球隊已封存或請求者已離開俱樂部：核准失敗並提示，不建立孤兒球員（Task 2）。
3. 最後一位管理員把自己降為成員、移除自己、或刪除帳號：一律被拒絕並顯示原因（Task 3、Task 6 測）。
4. 一般成員打開成員管理或名單編輯的網址：看不到其他人的 email／綁定，也無法呼叫 RPC（Task 1–3 權限檢查＋畫面守門）。
5. 一位球員在兩隊：「我」頁與首頁各隊都出現，綁定請求列出兩隊名單時同一人只出現一次（Task 4 測）。

---

### Task 1: 資料庫：每隊負責教練 `team_staff`

**Files:**
- Create: `supabase/migrations/20261222100001_team_staff.sql`
- Modify: `supabase/tests/permissions/checks_people.sh`（或新增 `checks_team_staff.sh` 並加進 `run.sh`）

**Interfaces:**
- Produces：表 `team_staff(team_id uuid references teams on delete cascade, user_id uuid references auth.users on delete cascade, primary key(team_id, user_id))`；RLS：俱樂部成員可讀；不開放直接寫入。RPC `set_team_staff(p_team_id uuid, p_user_id uuid, p_on boolean)`：只有該俱樂部 admin；`p_user_id` 必須是該俱樂部 staff 或 admin。

- [ ] **Step 1:** 寫權限檢查：admin 設定成功；staff、member、外人呼叫被拒；member 可讀、外人讀 0 筆；把 member 設為負責教練被拒；移除成員後 team_staff 也跟著消失（`remove_member` 後查不到）。
- [ ] **Step 2:** `run.sh` → FAIL（表不存在）。
- [ ] **Step 3:** 寫遷移；`remove_member` 用 `create or replace` 補上刪除該成員的 `team_staff`。
- [ ] **Step 4:** `run.sh` 全過；Commit。

### Task 2: 資料庫：新增小孩請求 `child_link_requests`

**Files:**
- Create: `supabase/migrations/20261222100002_child_link_requests.sql`
- Create: `supabase/tests/permissions/checks_child_requests.sh`（加進 `run.sh`）

**Interfaces:**
- Produces：表 `child_link_requests(id, club_id, team_id, requested_by, player_id null, first_name null, last_name null, status 'pending'|'approved'|'declined'|'cancelled', decided_by, created_at, decided_at)`；check：`player_id` 與姓名二擇一。RLS：請求者讀自己的、該俱樂部 can_coach 讀全部；不開放直接寫入。
- RPC：`request_child_link(p_team_id uuid, p_player_id uuid, p_first_name text, p_last_name text) returns uuid`（呼叫者須是俱樂部成員；`p_player_id` 須在該隊有效名單上；同一人同一球員已有 pending 則回傳既有 id；已是家長則拒絕 `already linked`）；`cancel_child_link(p_id uuid)`（只有請求者、只限 pending）；`decide_child_link(p_id uuid, p_approve boolean, p_jersey int) returns uuid`（can_coach；核准既有 → `add_guardian`；核准新小孩 → `add_player` 建立＋名單＋`player_guardians`；球隊封存或請求者已不是成員則拒絕；回傳 player id）。
- 通知：本批不新增通知種類（改 `notifications.kind` 的 check 需要刪除約束，會觸發正式資料庫確認）；教練從首頁教練卡的「N 筆待核准」看到請求，推播式通知排入第 4 批。

- [ ] **Step 1:** 寫權限檢查（至少 14 項）：家長送既有球員請求成功、重複送回同 id、已綁定被拒、非成員被拒、選不在該隊的球員被拒；家長只讀得到自己的、別的家長讀 0 筆、staff 讀全部；請求者取消成功、別人取消被拒；member 核准被拒；staff 核准既有 → 家長出現在 `player_guardians`；核准新小孩 → `players`、`roster_memberships`、`player_guardians` 各一筆；拒絕後不產生綁定；請求者離開俱樂部後核准被拒。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 寫遷移。
- [ ] **Step 4:** `run.sh` 全過；Commit。

### Task 3: 資料庫：刪除自己的帳號 `delete_my_account()`

**Files:**
- Create: `supabase/migrations/20261222100003_delete_my_account.sql`
- Create: `supabase/tests/permissions/checks_account.sh`（加進 `run.sh`）

**Interfaces:**
- Produces：`delete_my_account() returns void`，security definer：任何一個俱樂部中自己是唯一 admin → `raise exception 'last admin'`；否則刪 `club_members`、`player_guardians`、`team_staff`、pending 的 `child_link_requests`（標為 cancelled）、`players.user_id` 設 null、`profiles`，最後刪 `auth.users`（其他表 on delete cascade 收尾）。

- [ ] **Step 1:** 權限檢查：一般成員刪除成功且所有關聯消失、球員資料保留但 user_id 為 null；唯一 admin 被拒；有第二位 admin 時 admin 可刪；未登入呼叫被拒。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 寫遷移。
- [ ] **Step 4:** `run.sh` 全過；Commit。

### Task 4: 資料層：成員、綁定、名單、請求、刪帳號

**Files:**
- Modify: `src/data/types.ts`、`src/data/repository.ts`、`src/data/fakeRepository.ts`、`src/data/supabaseRepository.ts`、`src/data/queries.ts`
- Test: `src/__tests__/repositoryContract.test.ts`、`src/__tests__/members.test.ts`

**Interfaces:**
- Types：`Member { userId; name; role: Role; title: string | null; playerIds: string[]; childIds: string[] }`；`ChildRequest { id; teamId; playerId: string | null; firstName: string | null; lastName: string | null; status; requestedBy; requesterName; createdAt }`；`Player` 加 `teamIds: string[]`（多隊）並保留 `teamId`＝第一隊。
- Repository 新增：`listMembers()`、`setMemberRole(userId, role)`、`setMemberTitle(userId, title)`、`removeMember(userId)`、`linkPlayerUser(playerId, userId | null)`、`addGuardian(playerId, userId)`、`removeGuardian(playerId, userId)`、`unlinkMe(playerId)`、`listTeamStaff(teamId)`、`setTeamStaff(teamId, userId, on)`、`addPlayer(teamId, {firstName,lastName,jersey,position})`、`updateRosterEntry(teamId, playerId, jersey, position)`、`endRosterEntry(teamId, playerId)`、`listChildRequests()`、`requestChildLink(teamId, playerId | {firstName,lastName})`、`cancelChildLink(id)`、`decideChildLink(id, approve, jersey)`、`deleteMyAccount()`。
- 純函式（`src/lib/members.ts`）：`sortMembers(members)`（admin→staff→member，再依名字）、`memberRelationsLabel(member, players)`、`rosterChoices(players)`（多隊同一人只出現一次）。

- [ ] **Step 1:** 測試：`sortMembers` 排序；`rosterChoices` 去重；Fake 的 `requestChildLink` 重複送回同 id；`decideChildLink` 核准新小孩後 `getMe().children` 出現；`unlinkMe` 後消失；`MyContext` 對多隊球員 `teamIds` 兩隊都有、`nextEventFor` 兩隊活動都找得到。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作；首頁與「我」改用 `teamIds`（推翻第 1 批「只算第一隊」）。
- [ ] **Step 4:** `npx jest` 全過；Commit。

### Task 5: 畫面：成員管理、球隊名單與負責教練、核准請求

**Files:**
- Create: `src/app/members/index.tsx`（成員清單，staff 以上）、`src/app/members/[id].tsx`（角色、職稱、綁定為球員／家長、移除；角色只有 admin 能改）、`src/app/requests.tsx`（待核准的新增小孩，staff 以上）
- Modify: `src/app/team/[id].tsx`（顯示負責教練；staff 以上可新增球員、改背號位置、移出名單；admin 可設定負責教練）、`src/app/(tabs)/index.tsx`（教練卡顯示「N 筆新增小孩待核准」）、`src/app/(tabs)/me.tsx`（管理員與教練看到「成員」「待核准」入口）、`src/app/_layout.tsx`
- Test: `src/__tests__/memberActions.test.ts`

**Interfaces:**
- 純函式 `memberActions(target: Member, me: { userId; role }, adminCount: number) → { canChangeRole; canRemove; canLink }`：只有 admin 能改角色；最後一位 admin 不能降級或被移除；staff 能綁定球員／家長；member 全部 false。

- [ ] **Step 1:** 寫 `memberActions` 測試（含最後一位 admin）。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作畫面（非分頁畫面都包 `RequireRepo`）。
- [ ] **Step 4:** `npx jest`、`npx tsc --noEmit`、`npx expo lint` 零錯誤；Commit。

### Task 6: 畫面：「我」的小孩、新增小孩請求、解除綁定、刪除帳號

**Files:**
- Create: `src/app/add-child.tsx`（選球隊 → 從名單選或輸入姓名 → 送出；顯示「等待教練核准」）
- Modify: `src/app/(tabs)/me.tsx`（我的小孩可解除綁定；待核准請求可取消；刪除帳號）
- Test: `src/__tests__/addChild.test.ts`

**Interfaces:**
- 純函式 `childRequestInput(form) → { ok: true; value } | { ok: false; error: 'pickOrType' | 'nameRequired' }`；刪除帳號錯誤 `last admin` 對應繁中「你是這個俱樂部唯一的管理員，請先把管理員交給別人」。

- [ ] **Step 1:** 寫 `childRequestInput` 測試與 `last admin` 錯誤文字測試。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** 全部檢查零錯誤；Commit。

### Task 7: 第 2 批驗證與 PR

- [ ] **Step 1:** `npx jest`、`npx tsc --noEmit`、`npx expo lint`、`npx expo export --platform ios`、`run.sh` 全過。
- [ ] **Step 2:** 先問使用者，再把 Task 1–3 的遷移套到 `yzvrdgnszqrhqtdwnzei`；在交易內（測完 rollback）用真實帳號驗證：成員讀不到別人的請求、只有 admin 能設定負責教練、唯一 admin 不能刪帳號。
- [ ] **Step 3:** Mac 模擬器 `clubize-integration`（8085）git pull 並重新載入；截圖：成員清單、成員詳情、球隊名單編輯、新增小孩、待核准、「我」頁。**不在正式資料上建立或修改資料**；要走核准流程時先問使用者是否用測試俱樂部。
- [ ] **Step 4:** 整體審查（最強模型），Critical／Important 用 TDD 修；開 PR 合進 `claude/legacy-base-integration`。
