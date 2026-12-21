# 以舊版為底整合：第 1 批「舊版畫面接新資料庫」實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在整合分支上做出以舊版畫面為主、新版配色、接新共享資料庫的 App：登入、建立／加入俱樂部、首頁、球隊與球員、行程與出席、公告、通知、「我」頁、四種語言。

**Architecture:** 整合分支從 `main` 開出，把 `legacy-v1` 的畫面、元件、i18next、react-query、`Repository` 介面搬進來；`Repository` 改成對應新資料表的型別，由新的 `SupabaseRepository` 實作（盡量呼叫 `main` 既有的 `src/lib/*` 查詢與 RPC）。登入、俱樂部清單、轉頁規則沿用 `main` 的 `AuthProvider`、`ClubProvider`、`decideRoute`。資料庫只加兩個遷移：活動集合時間地點、請假原因的讀取權限。

**Tech Stack:** Expo SDK 58、React Native 0.88、Expo Router、TypeScript、i18next／react-i18next、@tanstack/react-query、Supabase（`yzvrdgnszqrhqtdwnzei`）、Jest（jest-expo）、權限測試 `supabase/tests/permissions/run.sh`（本機 Postgres 16+）。

**Spec:** `docs/superpowers/specs/2026-12-21-legacy-base-integration-design.md`

## Global Constraints

- 只用 Expo Go 內建的原生模組，不加 development build 套件；推播程式保留但 `pushSupported` 恆為 false 路徑（Expo Go）。
- 配色只用 `src/constants/theme.ts` 的 `Colors`（淺色、深色）；不得留下舊版藍色色碼 `#13294B`、`#24426F`。
- 語言：`zh-Hant`、`en`、`fr`、`de`；裝置語言 `zh-*` 一律繁中，其他不支援的用英文（沿用 `main` 的 `pickLanguage`）；日文移除。
- 不做：柔道／多運動、商店、未登入瀏覽、舊版申請審核加入、Demo 模式（App 內）、推播、開新球季。
- 權限只能收緊不能放寬；每個新遷移都要在 `supabase/tests/permissions` 有對應檢查，`run.sh` 全過。
- TDD：每個 task 先寫會失敗的測試。
- 分支：整合分支 `claude/legacy-base-integration`（從 `main` 開）；本批每個 task 一個 commit，一批一個 PR 合進整合分支，不合進 `main`。
- 每批結束：`npx jest`、`npx tsc --noEmit`、`npx expo lint`、`npx expo export --platform ios`、`run.sh` 全過，並在 Mac 模擬器另一個資料夾（`/Users/chinhao/Claude Project/clubize-integration`，Metro 用空的埠）走一次流程；不動 `clubize` 資料夾與正在跑的新版伺服器。

## Review Focus

1. 只是「成員」、沒有綁任何球員的人：首頁不出現小孩卡與教練卡，只顯示公告與近期行程，不當機（Task 8 測 `homeCards`）。
2. 一個活動屬於多支球隊（`event_teams` 多筆）：在每一隊的行程與這些隊員的家長首頁都要出現，且只出現一次（Task 4 測 `toClubEvent`、Task 8 測 `nextEventFor`）。
3. 已取消的活動：顯示「已取消」，回覆與點名按鈕停用（Task 9 測）。
4. 手機語言是簡體中文（`zh-Hans-CN`）或日文：前者進繁中、後者進英文；在「我」改過語言後重開 App 仍保持（Task 3 測）。
5. 別人家的請假原因：一般成員讀不到 `reason`，但看得到出席狀態；本人、家長、教練、管理員讀得到（Task 6 權限檢查）。

---

### Task 1: 整合分支與舊版程式搬入

**Files:**
- Create branch: `claude/legacy-base-integration` from `origin/main`
- Bring from `origin/legacy-v1`（`git checkout origin/legacy-v1 -- <paths>`）：`src/app/**`、`src/components/**`、`src/data/**`、`src/i18n/**`、`src/theme/**`、`src/lib/{confirm,dates,images,jersey,push,stats,privacy}.ts`、`src/sports/baseball/**`、`src/sports/index.ts`、`src/sports/SportContext.tsx`、`src/__tests__/**`
- Keep from `main`（不要被覆蓋，先備份 `src/lib`、`src/constants`、`src/hooks`、`src/i18n/pick-language.ts`、`src/i18n/*-strings.ts`、`src/components/scoring/**`、`supabase/**`、`app.json`）：所有 `src/lib/*`（含 `supabase.ts`、`scoring/**`）、`supabase/**`、`app.json`
- Delete：`src/app/(tabs)/shop.tsx`、`src/sports/judo/**`、`src/data/demoJudo.ts`、`src/i18n/locales/ja.json`、`src/i18n/app-store/**`、`src/app/approvals.tsx`、`src/components/onboarding/{JoinForm,Pending}.tsx`、舊版的 `supabase/migrations`、`seed.sql`、`dev/**`、`scripts/generate-seed.mjs`
- Delete 新版畫面（之後的 task 以舊版樣式重做）：`main` 的 `src/app/**`、`src/components/**`（`scoring/**` 先移到 `src/legacy-port/scoring/`，第 3 批再用）
- Modify：`package.json`（新舊依賴取聯集：加回 `i18next`、`react-i18next`、`intl-pluralrules`、`@tanstack/react-query`、`expo-notifications`；保留 `main` 的 `expo-camera`、`react-native-qrcode-svg`、`react-native-svg`、`react-native-url-polyfill`；jest 設定合併兩邊的 `moduleNameMapper` 與 `testMatch`）

**Interfaces:**
- Produces：一個能編譯、測試能跑的起點；舊版 `@/data/*`、`@/components/*`、`@/theme/*` 路徑不變；新版 `@/lib/*` 全在。

- [ ] **Step 1:** 開分支、搬檔、刪檔，`npm install`。
- [ ] **Step 2:** 在舊版 `src/lib/supabase.ts` 被 `main` 版取代後，暫時讓 `DataProvider` 只回 `status: 'loading'`（之後 Task 7 換掉），讓 `npx tsc --noEmit` 只剩與型別調整有關的錯誤；記下錯誤清單給 Task 4。
- [ ] **Step 3:** 跑 `npx jest src/lib` → 新版 `src/lib/**/__tests__` 全過（證明沒被覆蓋）。
- [ ] **Step 4:** Commit「整合分支：搬入舊版畫面與元件」。

### Task 2: 舊版色票改用新版配色

**Files:**
- Modify: `src/theme/palette.ts`
- Test: `src/__tests__/palette.test.ts`

**Interfaces:**
- Produces：`lightPalette`、`darkPalette`（型別 `Palette` 欄位不變），其值全部取自 `Colors`。

對應表（淺色 / 深色同名欄位照套）：`bg←background`、`card←backgroundElement`、`ink←text`、`muted←textSecondary`、`line←border`、`line2←backgroundSelected`、`navy←brand`、`onNavy←textOnBrand`、`accentText←brand`、`danger←accent`、`orangeBg←accentSoft`、`orangeFg←accent`、`okBg←successSoft`、`okFg←success`、`warnBg←warningSoft`、`warnFg←warning`、`blueBg←brandSoft`、`blueFg←text`、`purpleBg←lampSoft`、`purpleFg←text`、`badge←accent`；新增欄位 `lamp←lamp`（目前分頁指示條、進行中）。

- [ ] **Step 1: 寫測試** `it('maps every palette value from Colors')`：對 light／dark 各欄位 `expect(lightPalette.navy).toBe(Colors.light.brand)` 等全部對應；`it('has no legacy blue')`：`JSON.stringify(lightPalette)+JSON.stringify(darkPalette)` 不含 `#13294B`、`#24426F`。
- [ ] **Step 2:** `npx jest src/__tests__/palette.test.ts` → FAIL。
- [ ] **Step 3:** 依對應表改 `palette.ts`（import `Colors`），`Palette` 加 `lamp: string`。
- [ ] **Step 4:** 測試 PASS；Commit。

### Task 3: 四種語言（繁中、英、法、德）

**Files:**
- Modify: `src/data/types.ts`（`LANGS = ['zh-Hant','en','fr','de']`）、`src/i18n/index.ts`、`src/__tests__/i18n.test.ts`
- Create: `src/i18n/locales/zh-Hant.json`
- Test: `src/__tests__/i18n.test.ts`

**Interfaces:**
- Consumes：`pickLanguage(tags: string[]): Lang`（`src/i18n/pick-language.ts`，`main`）
- Produces：`deviceLanguage(): Lang` 改為 `pickLanguage(getLocales().map(l => l.languageTag))`；`LANGUAGE_NAMES = { 'zh-Hant': '繁體中文', en: 'English', fr: 'Français', de: 'Deutsch' }`；`setLanguage`、`restoreLanguage`、`currentLang` 簽名不變。

- [ ] **Step 1: 寫測試**：`describe.each([['zh-Hant',zhHant],['fr',fr],['de',de]])` 的「has every English key／no extra keys」；`it('picks zh-Hant for zh-Hans-CN')`、`it('picks en for ja-JP')`（mock `expo-localization.getLocales`）；`it('restores saved language')`（mock AsyncStorage 回 `'fr'` → `currentLang()==='fr'`）。
- [ ] **Step 2:** 跑 → FAIL（無 zh-Hant.json）。
- [ ] **Step 3:** 實作 `index.ts`；寫 `zh-Hant.json`（台灣繁體用語，所有 en key；與第 1 批無關的柔道、商店、審核 key 先從四個語言檔一起刪掉）。
- [ ] **Step 4:** PASS；Commit。

### Task 4: 領域型別對齊新資料表

**Files:**
- Modify: `src/data/types.ts`、`src/data/repository.ts`
- Create: `src/data/mappers.ts`、`src/data/fakeRepository.ts`（取代 `demoRepository.ts`、`demo.ts`，只給測試用）
- Test: `src/__tests__/mappers.test.ts`

**Interfaces:**
- Consumes：`EventRow`、`AttendanceRow`（`src/lib/events.ts`）、`Announcement`（`src/lib/announcements.ts`）、`Team`、`RosterPlayer`（`src/lib/teams.ts`）
- Produces（型別）：
  - `Localized` 移除，所有使用者輸入文字改為 `string`；`pickLocalized`、`L()` 移除。
  - `Club = { id; name; logoUrl: string | null; role: Role }`
  - `Team = { id; clubId; name; shortName: string | null; color: string | null; archived: boolean; playerCount: number }`
  - `Player = { id; teamId; firstName; lastName; jerseyNumber: string | null; position: string | null; bats; throws; userId: string | null }`
  - `EventKind = 'practice' | 'game' | 'other'`；`ClubEvent = { id; clubId; teamIds: string[]; kind; title; startsAt; endsAt; meetAt: string | null; meetPoint: string | null; venue: { id; name; address: string | null } | null; gameId: string | null; cancelled: boolean }`
  - `RsvpStatus = 'going' | 'absent' | 'maybe'`；`Attendance = { eventId; playerId; status: RsvpStatus | null; reason: string | null; checkedIn: boolean }`
  - `Post = { id; clubId; title; body; pinned; imageUrl: string | null; teamIds: string[]; createdAt; authorName: string | null }`
  - `MyContext = { userId; name; role: Role; children: Player[]; ownPlayers: Player[]; }`（`myPlayers(me)` 回 children＋ownPlayers 去重）
- Produces（函式，`mappers.ts`）：`toClubEvent(row: EventRow): ClubEvent`、`rsvpToStatus(r: 'yes'|'no'|'maybe'|null): RsvpStatus|null`、`statusToRsvp(s: RsvpStatus): 'yes'|'no'|'maybe'`、`toPost(a: Announcement): Post`、`summarize(rows: Attendance[], rosterIds: string[]): AttendanceSummary`
- Produces（`Repository` 第 1 批方法）：`getClub`、`getMe`、`listTeams`、`getTeam`、`listPlayers(teamId)`、`getPlayer`、`listEvents(scope, {from,to})`、`getEvent`、`listAttendance(eventId)`、`getAttendanceSummary(eventId)`、`setRsvp(eventId, playerId, status, reason)`、`setCheckIn(eventId, playerId, present)`、`createEvent(input)`、`updateEvent(id, input)`、`setEventCancelled(id, cancelled)`、`deleteEvent(id)`、`listPosts(filter,{limit})`、`getPost`、`savePost(id|null, input)`、`deletePost`、`uploadPostImage(localUri)`、`listNotifications`、`markNotificationRead`、`markAllNotificationsRead`、`listVenues()`。其餘舊版方法（審核、柔道、大頭照、角色、開新球季、成績）從介面拿掉，之後各批再加。

- [ ] **Step 1: 寫測試**：`toClubEvent` 對多隊活動 `teamIds` 等於 `event_teams` 的全部 team_id、`cancelled_at` 非 null → `cancelled: true`；`rsvpToStatus('yes')==='going'`、`('no')==='absent'`、`(null)===null`，`statusToRsvp` 反向；`summarize` 在 roster 5 人、2 going、1 absent 時回 `{going:2,absent:1,maybe:0,noReply:2,total:5}`，且不在 roster 的回覆不計。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作型別、mappers、`FakeRepository`（記憶體陣列，實作上列全部方法）。
- [ ] **Step 4:** PASS；`npx tsc --noEmit` 剩下的錯誤只在畫面檔（Task 8、9 處理）；Commit。

### Task 5: 資料庫：活動集合時間與地點

**Files:**
- Create: `supabase/migrations/20261221100001_event_meet.sql`
- Modify: `src/lib/events.ts`（`EVENT_SELECT` 加 `meet_at, meet_point`；`EventRow` 加兩欄）、`supabase/tests/permissions/checks_calendar.sh`

**Interfaces:**
- Produces：`events.meet_at timestamptz null`、`events.meet_point text null check (char_length(meet_point) <= 100)`、check `meet_at is null or meet_at <= starts_at`。寫入沿用既有 `events_write`（教練／管理員）。

- [ ] **Step 1: 寫權限檢查**（checks_calendar.sh）：教練可更新 `meet_at`、`meet_point`；一般成員更新回 0 列；`meet_at` 晚於 `starts_at` 被拒；`meet_point` 101 字被拒。
- [ ] **Step 2:** `run.sh` → 這幾項 FAIL。
- [ ] **Step 3:** 寫遷移。
- [ ] **Step 4:** `run.sh` 全過；Commit。（套用到線上資料庫在 Task 10。）

### Task 6: 資料庫：請假原因只給本人、家長與教練

**Files:**
- Create: `supabase/migrations/20261221100002_attendance_reason_private.sql`
- Modify: `src/lib/events.ts`（`loadAttendance` 改讀新視圖）、`supabase/tests/permissions/checks_calendar.sh`

**Interfaces:**
- Produces：`attendance_read` 改為「本人／家長（`private.manages_player` 或本人、`player_guardians`）或 `can_coach`」才讀得到整列；新增 `security definer` 函式 `public.event_attendance(p_event_id uuid) returns table(player_id uuid, rsvp text, reason text, checked_in boolean)`：成員可呼叫，`reason` 只在呼叫者是該球員本人、家長或教練／管理員時回值，否則為 null。`player_attendance` 既有統計不受影響。
- App：`loadAttendance(eventIds, playerIds?)` 改為對每個活動呼叫 `event_attendance`（回傳型別 `AttendanceRow` 不變）。

- [ ] **Step 1: 寫權限檢查**：家長 g3 讀自己小孩的 reason=`sick`；另一位一般成員 m 透過 `event_attendance` 讀到 `rsvp='no'`、`reason` 為空；m 直接 select `attendance` 回 0 列；教練 s3 讀到 reason；非成員 x 呼叫 `event_attendance` 回 0 列。既有 `checks_calendar.sh` 其他項仍過。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 寫遷移與 `loadAttendance` 修改。
- [ ] **Step 4:** `run.sh` 全過、`npx jest src/lib` 全過；Commit。

### Task 7: SupabaseRepository 與資料提供者

**Files:**
- Rewrite: `src/data/supabaseRepository.ts`、`src/data/DataProvider.tsx`、`src/data/queries.ts`
- Delete: `src/data/demoRepository.ts`、`src/data/demo.ts`、`src/__tests__/{demoRepository,supabaseRepository,deleteAccount,sports}.test.ts`（與已移除功能相關者）
- Test: `src/__tests__/repositoryContract.test.ts`

**Interfaces:**
- Consumes：Task 4 的 `Repository`、mappers；`useAuth()`、`useClubs()`（`main`）；`src/lib/{events,teams,announcements,notifications,announcement-image}.ts`
- Produces：`DataProvider` 只負責提供 `repo`（`new SupabaseRepository(clubId, userId)`，`clubId` 取 `useClubs()` 目前俱樂部）；`useRepo()` 不變；`queries.ts` 的 hooks 名稱保留舊版（`useClub`、`useMe`、`useTeams`、`useEvents`、`useAttendance`、`useAttendanceSummary`、`usePosts`…），react-query key 加上 `clubId`。移除 `status` 狀態機（轉頁交給 Task 8 的 `decideRoute`）。

- [ ] **Step 1: 寫契約測試**：同一組測試跑在 `FakeRepository` 上：`setRsvp` 後 `listAttendance` 看得到、`getAttendanceSummary` 數字正確；`listEvents({kind:'team',teamId})` 只回含該隊的活動；`setEventCancelled(id,true)` 後 `getEvent(id).cancelled===true`。（`SupabaseRepository` 由 Task 10 的模擬器流程與權限測試驗證。）
- [ ] **Step 2:** FAIL（契約測試檔不存在的方法）。
- [ ] **Step 3:** 實作三個檔；`SupabaseRepository` 每個方法對應：活動與出席→`loadEvents`／`loadEvent`／`loadAttendance`／`rpc('set_rsvp'|'set_check_in'|'set_event_cancelled')`、新增修改活動→`events`＋`event_teams`、公告→`loadAnnouncements` 與 `main` 現有的儲存方式、通知→`src/lib/notifications.ts`、球員→`roster_memberships` join `players`、`getMe`→`loadMyPlayers` 加上 `club_members.role`。
- [ ] **Step 4:** PASS、`npx tsc --noEmit` 剩畫面檔錯誤；Commit。

### Task 8: App 外框：登入、轉頁、頂欄與 5 個分頁、首頁

**Files:**
- Rewrite: `src/app/_layout.tsx`、`src/app/(tabs)/_layout.tsx`、`src/app/(tabs)/index.tsx`
- Port（`main` 的流程與邏輯，改用舊版 `components/ui.tsx` 元件與色票重排）：`sign-in.tsx`、`set-password.tsx`、`change-password.tsx`、`auth-callback.tsx`、`profile-name.tsx`、`welcome.tsx`、`create-club.tsx`、`join.tsx`、`invite/[code].tsx`、`scan.tsx`
- Create: `src/app/(tabs)/games.tsx`（第 1 批佔位：標題「比賽」與「比賽記分即將加入」空狀態，整合分支內才有，第 3 批取代）、`src/lib/home-cards.ts`
- Test: `src/__tests__/homeCards.test.ts`

**Interfaces:**
- Consumes：`decideRoute`（`src/lib/route-guard.ts`）、`useAuth`、`useClubs`、Task 7 hooks
- Produces：`homeCards(me: MyContext, events: ClubEvent[]): { children: { player: Player; event: ClubEvent | null }[]; coach: boolean }`、`nextEventFor(teamId: string, events: ClubEvent[]): ClubEvent | null`（取第一個未取消、`teamIds` 含該隊的活動）
- 外框：Stack 外包 `I18nextProvider`→`ThemeProvider`→`AuthProvider`→`ClubProvider`→`QueryClientProvider`→`DataProvider`；轉頁 effect 與 `main` 的 `_layout.tsx` 相同。頂欄：`headerStyle.backgroundColor = colors.navy`、`headerTintColor = colors.onNavy`、標題置中為俱樂部 logo（`club.logoUrl`，無則字首）＋名稱、右邊 `NotificationBell`、左邊選單按鈕第 1 批不顯示。分頁：`index`(首頁)、`teams`(球隊)、`schedule`(行程)、`games`(比賽)、`me`(我)，Ionicons 沿用舊版；`tabBarActiveTintColor = colors.navy`，選中分頁上方 3px `colors.lamp` 指示條（自訂 `tabBarIcon` 包一層 View）。

- [ ] **Step 1: 寫測試**：`homeCards` 對沒有小孩也沒有本人球員、角色 member 的人回 `{children:[], coach:false}`；角色 staff → `coach:true`；一位小孩屬 U12，活動 A 屬 [U12,U15] 已取消、活動 B 屬 [U12] → 小孩卡的 event 為 B；`nextEventFor` 在同一活動屬兩隊時對兩隊都回該活動。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作 `home-cards.ts` 與上列畫面。首頁照舊版：小孩卡（下次活動、集合時間地點、回覆狀態 Chip、回覆按鈕）、教練卡（只留「未回覆」KPI；未讀公告 KPI 等第 4 批）、最新公告 3 則、沒有小孩與教練卡時顯示近期 3 個活動。
- [ ] **Step 4:** PASS；Commit。

### Task 9: 球隊、球員、行程與出席、公告、通知、「我」

**Files:**
- Modify（改用 Task 4 型別與 Task 7 hooks，移除柔道／Localized／審核／大頭照引用）：`src/app/(tabs)/teams.tsx`、`team/[id].tsx`、`player/[id].tsx`、`(tabs)/schedule.tsx`、`event/[id].tsx`、`event/edit.tsx`、`news/index.tsx`、`news/[id].tsx`、`news/edit.tsx`、`notifications.tsx`、`(tabs)/me.tsx`、`components/domain.tsx`
- Port: 月曆元件 `main` 的 `src/components/month-calendar.tsx` 邏輯（`src/lib/calendar.ts`）改用舊版元件，放在行程分頁上方
- Delete（之後批次再做）：`team/edit.tsx`、`team/manage.tsx`、`player/edit.tsx`、`members/**`、`add-child.tsx`、`MemberRoles.tsx`、`useDeleteAccount.ts` 以外與刪除功能相關者
- Test: `src/__tests__/eventActions.test.ts`

**Interfaces:**
- Produces：`eventActions(e: ClubEvent, me: MyContext, now: Date): { canReply: boolean; canCheckIn: boolean; canEdit: boolean }`：`cancelled` → 三者皆 false；`canReply` 需 `myPlayers(me)` 有人在 `e.teamIds` 的隊上；`canCheckIn`、`canEdit` 需 `canCoach(me.role)`。
- 「我」頁：顯示名稱、角色 Chip（管理員／教練職員／成員＋家長、球員本人）、我的小孩（唯讀清單）、語言（四種）、外觀（淺色／深色／系統）、改密碼（只有 email 帳號）、切換俱樂部、登出、刪除帳號（沿用 `main` 的 `account.ts` 規則）。
- 行程分頁：上方月曆（有活動的日子有點，比賽用 `colors.lamp`），下方清單；活動編輯可選球場（`listVenues()`）、集合時間與地點。

- [ ] **Step 1: 寫測試**：`eventActions` 取消活動三者 false；家長且小孩在隊上 → `canReply` true、`canCheckIn` false；staff → `canCheckIn`、`canEdit` true；成員小孩不在該活動任一隊 → `canReply` false。
- [ ] **Step 2:** FAIL。
- [ ] **Step 3:** 實作 `eventActions` 並改上列畫面；`npx tsc --noEmit`、`npx expo lint` 零錯誤。
- [ ] **Step 4:** `npx jest` 全過；Commit。

### Task 10: 第 1 批驗證與 PR

- [ ] **Step 1:** `npx jest`、`npx tsc --noEmit`、`npx expo lint`、`npx expo export --platform ios`、`bash supabase/tests/permissions/run.sh` 全過，貼出摘要。
- [ ] **Step 2:** 把 Task 5、6 的遷移套到 Supabase `yzvrdgnszqrhqtdwnzei`（`apply_migration`），再用 `list_tables` 確認欄位、用兩個測試帳號確認請假原因只有家長與教練讀得到。
- [ ] **Step 3:** 在 Mac 的 `/Users/chinhao/Claude Project/clubize-integration` checkout 整合分支、`npm install`、`npx expo start --ios --port <空的埠>`，模擬器走一次：登入 → 建立俱樂部 → 邀請碼加入第二個帳號 → 首頁 → 球隊與球員 → 行程月曆 → 新增練習（含集合時間、球場）→ 家長回覆請假 → 教練點名 → 發公告（含圖）→ 鈴鐺通知 → 「我」切換四種語言與深色模式。截圖給 Chin-Hao。
- [ ] **Step 4:** 開 PR 合進 `claude/legacy-base-integration`（不是 `main`）。

## 後續批次（各自另寫計畫）

- 第 2 批：成員與角色管理、本人／家長綁定、新增小孩綁定請求（選名單或手動輸入，教練核准）、每隊負責教練 `team_staff`。
- 第 3 批：比賽分頁、從行程建比賽、逐球記分與即時觀看（`src/legacy-port/scoring` 改舊版樣式）、球員成績接 `player_record_stats`；完成後整合分支合進 `main`。
- 第 4 批：左上角球場與官方帳號、logo 管理、公告需確認已讀與教練卡未讀 KPI。
- 第 5 批：球員大頭照。
