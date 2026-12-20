# Email + 密碼登入（設計）

## 為什麼
每次登入都要切到信箱抄 6 位數驗證碼太麻煩。改成 email + 密碼，日常開 App 不用再收信。Google 保留，之後加 Apple。

## 目標
- 登入頁：email、密碼、「登入」；下方「還沒有帳號？註冊」「忘記密碼」；再下方 Google。
- 註冊：email + 密碼（至少 8 碼）+ 確認密碼 → 收一次 6 位數碼驗證 email → 自動登入。
- 忘記密碼（也是舊帳號第一次設定密碼的入口）：輸入 email → 收 6 位數碼 → 輸入碼與新密碼 → 直接登入。
- 用沒驗證過的帳號登入時，自動重寄驗證碼並切到輸入碼畫面。
- 錯誤訊息四種語言都有（繁中為主）。

## 非目標
- Apple 登入（之後另做）。
- 「貼上連結」備用登入方式移除；`auth-link` 模組保留給 Google 回呼與舊信件連結使用。

## 做法比較
1. **全部在 sign-in 頁用狀態切換（採用）**：登入／註冊／輸碼／重設密碼都在同一頁切換。忘記密碼時「碼 + 新密碼」一起填，先 verifyOtp(recovery) 再 updateUser，避免驗證成功瞬間被路由守門員帶走而來不及設密碼。
2. 拆成多個路由（/sign-up、/reset-password）：需要改路由守門員，重設密碼時登入狀態會先成立，處理較複雜。
3. 維持驗證碼、只加「記住登入」：沒解決需求。

## 設計
- 新模組 `src/lib/password-auth.ts`：`signInWithPassword`、`signUp`（回傳 `signedIn` 或 `needsCode`）、`confirmSignUp`、`resendSignUpCode`、`sendResetCode`、`resetPassword(email, code, newPassword)`、`passwordProblem(pw, confirm)`。
- `friendlyError` 新增：帳密錯誤、email 未驗證、密碼太短、已註冊、新舊密碼相同。
- Supabase：「Confirm email」需開啟；「Confirm signup」與「Reset password」信件範本要含 `{{ .Token }}`（6 位數碼）。
- 已註冊的 email 再註冊時 Supabase 不會報錯也不寄信，所以輸碼畫面提示「如果收不到碼，可能已註冊過，請用忘記密碼」。
