# FocusFlow AI 台灣手語學習網站

| 部分 | 資料夾 | 技術 |
|---|---|---|
| 前端 | `frontend/` | HTML、CSS、JavaScript |
| 後端 | `backend/` | Cloudflare Workers（TypeScript）、Anthropic API |
| 資料庫 | `database/` | Cloudflare D1（SQLite）；ERD 見 `database/ERD.md` |

功能：詞彙搜尋與分類、YouTube 示範影片、AI 提問（回答並推薦相關影片）。AI 只根據資料庫的詞彙回答，不描述手形或動作；找不到詞彙時不呼叫 AI。LINE 後端程式保留但暫未使用。

## 一、在自己電腦上執行（需安裝 Node.js 22 以上）
1. 解壓縮，開啟終端機：`cd focusflow/backend`
2. `npm install`
3. `npm test`　→ 看到「全部測試通過」
4. 複製設定檔：Windows `copy .dev.vars.example .dev.vars`，Mac `cp .dev.vars.example .dev.vars`
5. 用文字編輯器開 `.dev.vars`，把 `ANTHROPIC_API_KEY=` 後面填入你的金鑰（到 console.anthropic.com 建立）。不填也能用，但回答會是「未使用 AI」的資料庫比對。
6. `npm run db:local`（建立資料表並匯入 9 個詞彙）
7. `npm run dev`，瀏覽器開 http://localhost:8787

## 二、手動測試清單
1. 頁面下方的資料來源顯示「資料庫（後端 API）」。
2. 搜尋「謝謝」只剩 1 張卡片；點分類「問候」有 4 張。
3. 逐一按 9 張卡片的「播放示範影片」，確認影片與詞彙相符（請自己檢查）。
4. AI 提問輸入「怎麼跟老師說謝謝？」→ 出現回答與「老師」「謝謝」兩張影片卡片，卡片可播放。
5. 輸入「量子力學」→ 顯示找不到相關詞彙，並列出可查詢詞彙。
6. 把 `.dev.vars` 金鑰刪掉重啟 → 回答變成「（目前未使用 AI）」，影片推薦仍正常。

## 三、上傳 GitHub
1. 在 github.com 按 New repository，取名 `focusflow`，建議選 Private，不要勾選任何初始化檔案。
2. 在 `focusflow` 資料夾執行：
```
git init
git add .
git commit -m "FocusFlow 手語學習網站"
git branch -M main
git remote add origin https://github.com/你的帳號/focusflow.git
git push -u origin main
```
`.dev.vars`（金鑰）已被 `.gitignore` 排除，不會上傳。上傳前請確認 GitHub 上看不到金鑰。

## 四、部署 Cloudflare（Workers Builds，連接 GitHub）
**1. 建立資料庫並匯入資料（只做一次）**：Cloudflare → Storage & Databases → D1 → `focusflow` → Console，先貼上 `database/schema.sql` 全部內容執行，再貼上 `database/seed.words.sql` 執行。
**2. 填入 D1 ID**：在同一頁複製 Database ID，貼到 `backend/wrangler.toml` 的 `database_id`，commit 並 push。
**3. 確認 Worker 名稱**：`wrangler.toml` 的 `name` 必須和 Cloudflare 上的 Worker 名稱完全相同。
**4. Builds 設定**（Worker → Settings → Builds）：Root directory 填 `backend`；Build command 留空；Deploy command 填 `npm run deploy`；Production branch 填 `main`。
**5. 設定金鑰**（Worker → Settings → Variables and Secrets → Add，類型選 Secret）：名稱 `ANTHROPIC_API_KEY`。這裡不是 Builds 的 Build variables。
**6.** 推送程式碼觸發部署，完成後用 workers.dev 網址重做第二部分測試。
部署失敗時，到 Deployments → Builds 點進該次建置看 log，`npm run deploy` 會先印出中文的檢查結果。

## 注意
- 目前沒有每位使用者的流量限制；只有每日 AI 呼叫上限（`AI_DAILY_LIMIT`，預設 200）。公開給很多人使用前建議再加強。
- 使用者的提問會存進資料庫（`questions`），請在網站上告知使用者。
- 修改詞彙：同步更新 `database/seed.words.sql` 與 `frontend/js/data.js`（備用資料）。
