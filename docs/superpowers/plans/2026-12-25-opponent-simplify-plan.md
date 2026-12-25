# 簡化對手的比賽紀錄 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 沒有名單的對手只留「對手換投」（投手 1～4 可選），失誤只選守位。

**Architecture:** 臨時選手的 id 規則集中在 `src/lib/scoring/slots.ts`，投手與打序分開；沿用現有的 `pit` 換投事件與重播引擎，不改資料庫。舊比賽的設定沒有臨時投手，照原本方式重播與操作。

**Tech Stack:** Expo SDK 58、TypeScript、jest-expo

**Spec:** `docs/superpowers/specs/2026-12-25-opponent-simplify-design.md`

## Global Constraints

- 對手投手固定 4 位，投手 1 先發，可以換回。
- 有名單的一方完全不變；舊設定重播結果不變。
- 臨時選手不得存成個人成績。
- 新文字要有繁中、英、法、德。

## Review Focus

- 換回投手 1：用球數接著累計（Task 1）。
- 換投後按上一步：回到前一位投手（Task 2）。
- 改版前開始、還在進行的比賽：維持原本的按鈕（Task 2）。
- 失誤選「不指定」：不算給任何守位（Task 1）。
- 我方守備時的失誤：仍列出我方球員（Task 2）。

### Task 1：臨時選手、引擎與紀錄表

**Files:** Create `src/lib/scoring/slots.ts`、`src/lib/scoring/__tests__/slots.test.ts`；Modify `engine.ts`、`data.ts`、`box.ts`

**Interfaces（Produces）:** `isSlot(id)`、`slotLineup(side, n): LineupInput`、`slotPitcherIds(side): string[]`、`slotFielderId(side, pos): string`、`slotFielderPos(id): Pos | null`、`hasSlotPitchers(lineup): boolean`、`slotPlayers(side, n, names: SlotNames)`、`fieldErrors(state, side): { pos: Pos; n: number }[]`

- [ ] 寫失敗測試：先發投手 1、換投、換回累計、失誤守位、不存成績、舊設定重播
- [ ] 確認失敗，實作，確認通過，commit

### Task 2：記分畫面、紀錄表畫面與文字

**Files:** Modify `scorer.tsx`、`box-score.tsx`、`scoring-strings.ts`、`src/app/game/[id].tsx`、`live-game-card.tsx`；Test `src/__tests__/scorerOpponent.test.tsx`

- [ ] 寫失敗測試：實際點按記分畫面，檢查按鈕、換投清單、上一步、失誤選單、我方不變、舊比賽不變
- [ ] 確認失敗，實作，確認通過，commit

### Task 3：驗證

- [ ] 全部測試、型別檢查、lint、資料庫權限測試
- [ ] 本機資料庫實際存一場的賽前設定、換投與完成比賽，再看畫面截圖
