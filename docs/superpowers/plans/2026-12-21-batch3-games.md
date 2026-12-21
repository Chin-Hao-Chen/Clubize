# 第 3 批：比賽與記分 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 舊版為底的整合分支接上比賽：比賽分頁、從行程建比賽、比賽頁（教練逐球記分、其他人看即時比分與攻守紀錄表、賽後總結）、球員頁本季與生涯成績。

**Architecture:** 記分邏輯（src/lib/scoring）已在整合分支。main 版畫面已放在 src/legacy-port（不編譯），這批把它們搬進 src/components/scoring、改用整合分支的匯入路徑，觀看畫面改成 B 計分板風（黑底、黃色大比分、燈號）。新增攻守紀錄表（box score）的純函式與元件。不改資料庫：失誤守備員記在事件 payload，個人失誤寫進既有的 player_record_stats.fielding。

**Tech Stack:** Expo SDK 58、Expo Router、TypeScript、react-query、Supabase RPC、Jest。

**Spec:** 使用者確認的設計（討論串訊息）：比賽分頁分進行中／即將開始／已結束，教練可新增；從行程建比賽選我方球隊、對手（訪客球隊或新增）、主客場、正式賽／友誼賽；開始記分後對手、主客場、類型鎖定；比賽頁照 main 版記分流程，外觀 B 計分板風；文字紀錄可切換成攻守紀錄表；球員頁顯示本季與生涯打擊、投球。

## Global Constraints
- 不改資料庫結構、不寫任何 migration。
- 文字四種語言（zh-Hant、en、fr、de），比賽相關字串放 src/i18n/scoring-strings.ts。
- 配色只用 constants/theme 的顏色；計分板深色底 #111111、比分黃 #F2B134。
- 記分大按鈕高度至少 56。

## Review Focus
- 打者表：代打、代跑換上的人排在原棒次下面，不另起一棒。
- 投手表：同一位投手中途換守位再回投，只出現一列。
- 失誤沒選守備員（舊紀錄）時，全隊失誤照算，個人失誤為 0。
- 對方是「第 N 棒」（沒有名單）時，表格仍能顯示、成績不送進資料庫。
- 非教練看不到新增比賽、開始記分、接手按鈕。

---

### Task 1: 失誤守備員與攻守紀錄表資料

**Files:** Modify `src/lib/scoring/engine.ts`, `src/lib/scoring/data.ts`; Create `src/lib/scoring/box.ts`; Test `src/lib/scoring/__tests__/box.test.ts`, `engine.test.ts`

**Interfaces — Produces:**
- `GameEvent` play 加 `fielder?: string | null`；`PlayRec.fielder: string | null`（只有 k==='err' 才有值）。
- `boxScore(s: GameState, side: Side): { batters: BoxBatter[]; pitchers: BoxPitcher[] }`
  - `BoxBatter = { pid: string; slot: number; sub: boolean; pos: Pos | ''; ab: number; h: number; rbi: number; hr: number; e: number }`
  - `BoxPitcher = { pid: string; o: number; k: number; bb: number; r: number; er: number }`
- `recordStats` 每位球員多 `fielding: { e: number }`（e>0 才放）。

Tests (先失敗)：
- err 事件帶 fielder → PlayRec.fielder 等於該 id；其他 play 為 null。
- boxScore：先發依棒次；代打換上的人 slot 與原打者相同、sub=true、排在原打者後面；打數／安打／打點／全壘打正確。
- 失誤歸給 fielder；沒 fielder 的 err 不算個人。
- 投手依上場順序，局數用出局數，三振、保送（含故意四壞）、失分、責失分正確。
- recordStats 帶 fielding.e。

### Task 2: 記分元件搬進來並套 B 風格

**Files:** Move `src/legacy-port/scoring/*` → `src/components/scoring/*`；Create `src/components/scoring/box-score.tsx`；Modify tsconfig/jest 的 legacy-port 排除（保留 sports）。

- board：LineScore、CountDots、Diamond 改成深色計分板樣式；新增 `ScoreBug`（雙隊比分、局數、球數、出局）。
- scorer：按「失誤」後多一步選守備員（守方目前在場上的 9 人，可略過）；按鈕高度 ≥56。
- `BoxScore({ ctx, state })`：兩隊各一張，打者表欄位 守位／打數／安打／打點／全壘打／失誤，投手表 局數／三振／保送／失分／責失分。
- 觀看畫面 `Segmented` 切換「文字紀錄／攻守紀錄表」。
- 驗證：`npx tsc --noEmit` 0 錯誤；jest 全綠。

### Task 3: 比賽資料與從行程建比賽

**Files:** Modify `src/data/repository.ts`, `supabaseRepository.ts`, `fakeRepository.ts`, `queries.ts`, `types.ts`, `src/app/event/edit.tsx`；Test `src/__tests__/supabaseRepository.test.ts`

- `listGames(): Promise<GameListItem[]>`：俱樂部球隊的比賽（不含取消），附記錄狀態與比分。
- `listGuestTeams(): Promise<{id,name}[]>`（`loadGuestTeams`）。
- `saveGameEvent(i: GameEventInput): Promise<string>`：opponentId 為 'new' 時先 `create_guest_club` + `create_team`，再 `save_game_event`。
- 編輯器選「比賽」時顯示 我方球隊、對手、主客場、正式／友誼、賽事名稱；比賽已開始則鎖定。
Tests：saveGameEvent 送出的 RPC 參數；新對手先建訪客俱樂部；友誼賽不送賽事名稱。

### Task 4: 比賽分頁與比賽頁

**Files:** Modify `src/app/(tabs)/games.tsx`；Create `src/app/game/[id].tsx`；Modify `src/app/event/[id].tsx`（比賽活動加「比賽頁」按鈕）、`src/app/_layout.tsx`（註冊路由）。

- 分頁：進行中／即將開始／已結束三段，教練有「新增比賽」。
- 比賽頁：照 main 流程（開始記分、賽前名單、記分、接手、即時觀看、總結），觀看用 B 風格與切換表。
Tests：分組函式 `groupGames(rows)` 的單元測試（放 src/lib/games-list.ts）。

### Task 5: 球員頁成績

**Files:** Move `src/legacy-port/sports/baseball/BaseballPlayerStats.tsx` → `src/components/player-stats.tsx`，改接 `player_season_stats` / `player_career_stats` 與 totalsFrom；`src/app/player/[id].tsx` 顯示。
Tests：`totalsFrom` 已有；新增 `seasonRows(rows, year)` 篩本季的測試。

### Task 6: 驗證
- `npx jest` 全綠、`npx tsc --noEmit`、`npx expo lint`。
- 權限測試：`su postgres -c "cd /home/user/clubize/supabase/tests/permissions && bash run.sh"`。
- 模擬器：用 Remote Control 在整合資料夾實測（不改正式資料），截圖給使用者。
