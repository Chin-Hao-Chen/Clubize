# 公告需確認已讀、多守位、俱樂部簡介 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 補上三項功能，權限由資料庫把關。
**Architecture:** 三個遷移加權限測試；App 沿用 ClubRepository → React Query → 畫面。
**Spec:** docs/superpowers/specs/2026-12-26-ack-positions-description-design.md

## Global Constraints
- 使用者文字：zh-Hant、en、fr、de 四種語言都要有。
- 舊版 App 呼叫的函式簽名要繼續能用。
- 正式資料庫在使用者同意前不動。

## Review Focus
- 舊版 App 編輯公告：不可以把「需要確認」關掉。
- 連按兩次「我已讀」：只有一筆，保留第一次時間。
- 離開俱樂部的人：不算在人數與名單。
- 改俱樂部簡介後回到「球隊」分頁：馬上看到新的。
- 選滿 4 個守位再點：不改變；取消主守位後，下一個變主守位。

### Task 1: 資料庫
- [ ] 測試 `checks_announcement_reads.sh`、`checks_positions_description.sh`，先失敗
- [ ] `20261226000004_club_description.sql`：`clubs.description text`（≤500）、欄位 update 權限
- [ ] `20261226000005_multi_position.sql`：position ≤20 字、最多 4 個
- [ ] `20261226000006_announcement_reads.sql`：`announcements.needs_ack`、`announcement_reads`、`save_announcement(…, p_needs_ack boolean)`、`confirm_announcement_read(p_id uuid)`、`my_announcement_reads(p_club_id uuid) → (announcement_id, title, read_at)`、`announcement_read_report(p_id uuid) → (user_id, name, read_at)`

### Task 2: 俱樂部簡介
- [ ] `Club.description: string | null`；`club-about` 元件；俱樂部設定欄位；換俱樂部資料時更新快取

### Task 3: 多守位
- [ ] `src/lib/positions.ts`：`parsePositions(s: string | null): string[]`、`joinPositions(list: string[]): string | null`、`limitPositions(prev: string[], next: string[]): string[]`；名單、球員頁、新增與編輯表單

### Task 4: 公告
- [ ] `Post.needsAck`、`PostInput.needsAck`；repository `listMyReads()`、`confirmRead(postId)`、`getReadReport(postId)`
- [ ] `src/components/announcement-ack.tsx`：`AckButton`、`ReadReport`、`PendingAcks`；編輯開關、公告頁、首頁、清單標籤

### Task 5: 驗證
- [ ] 全部測試、型別、lint、iOS 打包、權限測試、瀏覽器接測試資料庫走一遍
