# 首頁即時比分卡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 比賽進行時，首頁最上方顯示會自動更新的比分卡，點下去到比賽頁。

**Architecture:** 純函式決定顯示哪些比賽與文字；資料層只查進行中的比賽；卡片沿用 `useGameFeed` 重播事件。不改資料庫。

**Tech Stack:** Expo Router、React Query、Supabase Realtime、Jest。

**Spec:** `docs/superpowers/specs/2026-12-22-home-live-score-design.md`

## Global Constraints
- 介面文字 zh-Hant／en／fr／de 四種都要有，中文用台灣繁體。
- 不新增套件、不改資料庫。

## Review Focus
1. 首頁還掛著時打開同一場比賽：不能因頻道同名而當掉（Task 2）。
2. 記分員按「上一步」：比分要退回（Task 2）。
3. App 從背景回來：要補讀（Task 2）。
4. 忘了結束的舊比賽不能一直佔著首頁（Task 1）。
5. 只有對方在記分：不能顯示成 0：0（Task 3）。

### Task 1: 選出要顯示的比賽
**Files:** Create `src/lib/live-games.ts`；Modify `src/data/types.ts`、`src/lib/games-list.ts`、`src/data/{repository,supabaseRepository,fakeRepository,queries}.ts`；Test `src/lib/__tests__/live-games.test.ts`、`src/__tests__/supabaseRepository.test.ts`
**Produces:** `GameListItem` 加 `homeTeamId`、`awayTeamId`；`liveGames(list: GameListItem[], myTeamIds: string[], now: Date): GameListItem[]`；`repo.listLiveGames()`；`useLiveGames()`
- [x] 測試：只留 `status === 'live'`；開賽超過 24 小時的不顯示；自己球隊在前，其次開賽時間早的在前
- [x] 確認失敗 → 實作 → 通過 → commit

### Task 2: 即時資料可以同時用在兩個畫面
**Files:** Create `src/lib/scoring/feed-channel.ts`；Modify `src/lib/scoring/data.ts`；Test `src/lib/scoring/__tests__/feed-channel.test.ts`
**Produces:** `watchGame(client, gameId, recordId: string | null, onChange: () => void): () => void`；`useGameFeed(gameId, clubId, slotName, active = true)`
- [x] 測試（用真的 supabase-js client）：同一場比賽可同時訂閱兩次；停止其中一個不影響另一個；有不加過濾的 `game_events` DELETE 綁定；連上時呼叫 `onChange`
- [x] 確認失敗 → 實作 → 通過 → commit

### Task 3: 比分卡與首頁
**Files:** Create `src/components/live-game-card.tsx`；Modify `src/app/(tabs)/index.tsx`、`src/i18n/scoring-strings.ts`、`src/lib/live-games.ts`；Test `src/lib/__tests__/live-games.test.ts`、`src/__tests__/liveGameCard.test.tsx`
**Produces:** `liveSituation(snap: LiveSnapshot, t): string`；`LiveGameCardView({ game, state, onPress })`；`LiveGames()`
- [x] 測試：`4 局下 · 1 出局 · 一、三壘有人`、滿壘、壘上無人、英文單複數；沒有 state 時不出現比分；`state.over` 時顯示「已結束」且沒有局數
- [x] 確認失敗 → 實作 → 通過 → commit

### Task 4: 驗證
- [x] 全部測試、typecheck、lint、資料庫權限測試（加上一般成員讀得到、非登入者讀不到）
- [x] 本機完整 Supabase＋網頁版走一遍：沒比賽、開始記分、得分、上一步、點進比賽頁再返回、結束
