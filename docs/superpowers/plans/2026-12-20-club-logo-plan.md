# 俱樂部 logo Implementation Plan

**Goal:** 管理員可上傳／更換／移除俱樂部 logo，App 標題與切換清單顯示 logo。
**Architecture:** 公開 Storage bucket `club-logos` + `clubs.logo_path`；`useClubs` 帶出公開網址；`ClubLogo` 元件顯示。
**Tech Stack:** Expo SDK 55、expo-image、expo-image-picker、expo-image-manipulator、Supabase。
**Spec:** docs/superpowers/specs/2026-12-20-club-logo-design.md

## Review Focus
- 換 logo 後舊檔要刪除；公開網址要帶版本避免快取舊圖（路徑每次不同即可）。
- 非管理員不可上傳／改 logo_path（Storage policy + clubs_update 既有權限 + check constraint）。
- 名稱為空白或英文時，首字圖示正常（取第一個字元並大寫）。

### Task 1: 資料庫 migration `20261220000004_club_logos.sql`
- `clubs.logo_path` + check（`private.path_club(logo_path) = id`）
- bucket `club-logos` 公開、1 MB、jpeg/png/webp；insert/update/delete policy 限 `private.is_admin(path_club(name))`
- 套用到 Supabase 專案並驗證

### Task 2: `src/lib/club-logo.ts`
- `logoInitial(name: string): string`（測試：`'台北老鷹'→'台'`、`' bears'→'B'`、`''→'?'`）
- `clubLogoUrl(path: string | null): string | null`
- `pickClubLogo()`、`uploadClubLogo(clubId, uri)`、`removeClubLogo(path)`

### Task 3: 顯示
- `ClubSummary` 加 `logoUrl`；`ClubLogo` 元件；`Screen` 加 `titleIcon`；首頁、俱樂部分頁、切換清單使用。

### Task 4: 管理員設定區塊 + 中英文字串；lint、tsc、jest。
