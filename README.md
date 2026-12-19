# Clubize

給棒球俱樂部用的 iPhone App：管理員、球員、家長。Expo（React Native + TypeScript）＋ Supabase。

設計文件：`docs/superpowers/specs/2026-12-19-clubize-design.md`
第 1 階段計畫：`docs/superpowers/plans/2026-12-19-phase1-plan.md`

## 開始（Mac）

```bash
git clone https://github.com/Chin-Hao-Chen/clubize
cd clubize
npm install
npx expo start --ios      # 開 Xcode 的 iPhone 模擬器
```

`.env` 已經包含 Supabase 網址與 publishable key（可以公開，資料由 RLS 保護）。

實體 iPhone：裝 Expo Go，用相機掃終端機上的 QR code。

### 每次 PR 合併後更新

```bash
git pull && npm install
```

然後在 Metro 終端機按 `r` 重新載入模擬器上的 App。

## 測試

```bash
npm test                       # 邀請碼、路由、錯誤訊息、多語系
PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh   # 資料庫權限（本機 Postgres 16 以上）
npx tsc --noEmit && npx expo lint
```

## Supabase 設定

- 專案：`clubize`（eu-central-2）。資料表與權限在 `supabase/migrations/`。
- 舊版 Clubize 的資料備份在資料庫的 `legacy_v1` schema（不對外開放），確認不需要後可刪除。
- Authentication > URL Configuration > Redirect URLs 要有 `clubize://**` 與 `exp://**`，信裡的登入連結才會打開 App。
- 6 位數驗證碼需要自己的寄信服務（見 baseball-league-app 的 README，Resend 設定步驟相同）；設定前信裡只有登入連結，點連結一樣能登入。

## 語言

英文、法文、德文（`src/i18n/strings.ts`）。預設依手機語言，可在「Club」頁切換。

共享資料結構設計：https://claude.ai/artifact/5BJuBCocarjeFRCesSoZ5L
