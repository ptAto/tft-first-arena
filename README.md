# First Arena · S1

[公開牌位賽](https://ptato.github.io/tft-first-arena/) ｜ [評分紀錄](https://github.com/ptAto/tft-first-arena/actions)

社群研究用的八人離線模擬環境。採聯盟戰棋 19.2b 快照，從 1-1 出發，第一名得 1，其他得 0。對手、戰鬥時序、掉落及部分增幅經過簡化。結果僅反映此模擬器。請勿用於即時對戰輔助。

## 訓練與參賽

使用 Node.js 22，不需要安裝相依套件。大量訓練建議在 Kaggle 執行，可將公開庫下載為 ZIP 並解壓到筆記本工作目錄。以下在含 selfplay.js 的目錄執行。

```sh
node rank.js test
node selfplay.js 16 64 2 league
```

依序為批數、每批八人局數、工作執行緒數、輸出目錄。每 16 批輸出一次，範例會產生 league/policy-016.json。純自我對弈和規則對手交錯。這是可從零訓練的公開基線，未附私人訓練權重。可修改 selfplay.js 的優化方式，輸出需符合 coach.js 的八組權重。若只是試投稿，可下載 [零權重範本](docs/template.json)。

1. 到網站選擇權重檔。網頁只取 version 和 w，核對維度、有限值與絕對值上限 10。
2. 複製壓縮後的 JSON，開啟 GitHub Issue，保持標題 `[S1] Entry`。只貼純 JSON，不加程式碼框，送出後權重會公開。請勿提交任何機密。
3. 每個新 Issue 觸發 GitHub Actions。只解讀數字，使用固定推論函式。失敗時查看 Actions，修正後開新 Issue。編輯舊 Issue 不會重算。每人保留編號最新的有效提交，撤銷可聯絡維護者。

## 評分

挑戰者和七名規則對手共用牌庫。每份模型使用同樣的 32 個開局，種子從 710000000 起，依第一名次數排序，同分並列。這是小樣本公開測試，可能過度適應已知種子。沒有獎金或真人排位換算。歡迎透過 PR 提交模擬器修正、訓練演算法及可重現的測試。

## 資料與權利

數值參考 [Riot 19.2](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/)、[Tactics.Tools](https://tactics.tools/info/units) 和 [掉落資料](https://tftez.gg/info/rounds-loot/)。本專案不含遊戲圖像、音樂或客戶端。非 Riot Games 官方產品，未經其背書。遊戲名稱及相關內容權利屬原權利人。
