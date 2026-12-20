# Email + 密碼登入 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 6 位數驗證碼登入換成 email + 密碼（註冊與忘記密碼時才收一次碼），保留 Google。

**Architecture:** 與 Supabase Auth 的互動集中在 `src/lib/password-auth.ts`（可單元測試）；`src/app/sign-in.tsx` 只負責畫面狀態（signIn / signUp / code / forgot / reset）。

**Tech Stack:** Expo SDK 58、supabase-js 2、jest-expo。

**Spec:** `docs/superpowers/specs/2026-12-20-email-password-sign-in-design.md`

## Global Constraints
- 密碼至少 8 碼；驗證碼 6 位數。
- 四種語言字串（en、fr、de、zh-TW）都要有。
- 不改資料庫結構。

## Review Focus
- email 前後空白、大小寫：一律 `trim().toLowerCase()` 後送出（password-auth 測試）。
- 未驗證帳號用密碼登入：回傳 `needsCode` 並重寄驗證碼，而不是只顯示錯誤（password-auth 測試）。
- 重設密碼時驗證碼錯誤：不可呼叫 `updateUser`（password-auth 測試）。
- 兩次密碼不同／太短：送出前就擋下（`passwordProblem` 測試）。
- Supabase 英文錯誤要換成翻譯 key（errors 測試）。

---

### Task 1: password-auth 模組與錯誤訊息

**Files:**
- Create: `src/lib/password-auth.ts`, `src/lib/__tests__/password-auth.test.ts`
- Modify: `src/lib/errors.ts`, `src/lib/__tests__/errors.test.ts`

**Interfaces — Produces:**
- `MIN_PASSWORD = 8`
- `passwordProblem(pw: string, confirm?: string): string | null` → `'errors.passwordShort'` / `'errors.passwordMismatch'` / null
- `signInWithPassword(email, password): Promise<'signedIn' | 'needsCode'>`（`email not confirmed` 時呼叫 `resend({type:'signup'})` 回 `needsCode`；其他錯誤 throw）
- `signUp(email, password): Promise<'signedIn' | 'needsCode'>`（有 session 回 signedIn）
- `confirmSignUp(email, code): Promise<void>`（`verifyOtp type 'signup'`）
- `resendSignUpCode(email): Promise<void>`
- `sendResetCode(email): Promise<void>`（`resetPasswordForEmail`）
- `resetPassword(email, code, newPassword): Promise<void>`（`verifyOtp type 'recovery'` 成功後 `updateUser({password})`）
- `friendlyError` 新 key：`errors.badLogin`（invalid login credentials）、`errors.passwordShort`（password should be at least）、`errors.alreadyRegistered`（user already registered）、`errors.samePassword`（should be different from the old password）

- [ ] 寫失敗測試（各函式呼叫正確參數、email 正規化、錯誤路徑）→ 跑 `npx jest password-auth errors` 看到 FAIL
- [ ] 實作 → 跑測試 PASS → commit

### Task 2: 登入畫面與字串

**Files:** Modify `src/app/sign-in.tsx`, `src/i18n/strings.ts`

- [ ] 畫面模式：`signIn`（email、密碼、登入、註冊／忘記密碼連結、Google）、`signUp`（email、密碼、確認密碼）、`code`（輸入註冊驗證碼、重寄、提示已註冊者用忘記密碼）、`forgot`（email → 寄碼）、`reset`（碼 + 新密碼 + 確認）。移除貼上連結。
- [ ] `npx tsc --noEmit`、`npx expo lint`、`npx jest` 全過 → commit

### Task 3: Supabase 設定與實測
- [ ] 確認 Confirm email 開啟、Confirm signup／Reset password 範本含 `{{ .Token }}`
- [ ] 模擬器實跑：註冊 → 輸碼 → 登入；登出 → 密碼登入；忘記密碼 → 新密碼登入；登入後讀取俱樂部資料（RLS 正常）
