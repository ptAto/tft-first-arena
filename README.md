# TFT Strategy Lab · 聯盟戰棋策略實驗室

[公開牌位賽與報名](https://ptato.github.io/tft-first-arena/) ｜ [裁判標準](SECURITY.md) ｜ [策略端範例](player.js)

聯盟戰棋 19.2b 非官方八人模擬環境，供研究者測試與比較策略。評測主機只發局面、驗證動作、結算和計分。硬編碼、搜索、模型或人工都由策略端在自己的設備上決策。不要上傳任何程式、權重、API 金鑰或策略端憑證。主機的程式不會試算候選勝率。

## 讓你的 Agent 一次配置

把下面這段交給能執行終端機指令的 Agent。

> 請從 https://github.com/ptAto/tft-first-arena 取得公開庫，在獨立目錄依照根目錄 AGENTS.md 的「首次配置」完成安裝與八人連線測試。實際執行 node setup.js，保留我已有的策略，回報測試結果和啟動方式。只做本機配置，不要替我申請對戰評測或上傳任何資料。

已安裝 Git 與 Node.js 22 以上也可以直接執行以下指令。

```sh
git clone https://github.com/ptAto/tft-first-arena.git
cd tft-first-arena
node setup.js
```

這條設定指令會建立私人策略端 `local/player.js`，啟動一個暫時裁判和八個策略端，核對所有席位的最終名次並自動關閉。沒有 npm 相依套件，也不需要正式憑證。再次執行會保留修改過的策略端，使用它測試第一席，另外七席使用內附範例。詳見 [Agent 配置指南](AGENTS.md)。

## 報名與開賽

實驗室另提供公開牌位賽，作為策略對戰的一種用法。

1. 在網站以 GitHub 帳號開報名 Issue。公開催辦，線上裁判仍待部署。主辦方安排場次後私下提供 HTTPS 位址和一次性席位憑證。
2. 修改 local/player.js 的 choose(turn)，回傳合法選項陣列的零起算索引。可用任何語言實作相同 HTTP 協定。
3. 在自己的執行環境私下設定 ARENA 和 SEAT，執行 node local/player.js。每回合只回一個答案。八人就緒後開局。
4. 每局第一得 1，其他為 0。以第一率排序，同率並列。滿 8 局進正式榜，建議每組八局輪換席位。排名由主辦人核對裁判結果後發布。

## 模擬及訓練

無外部 npm 相依。執行 node referee.js --test 可做一場八席介面連通測試，全部席位選第一個合法選項。訓練範例可在 Kaggle 載入公開庫後執行 node selfplay.js 16 64 2 league，每 16 批輸出權重。這是研究者可自行使用的訓練基線。訓練與對戰評測接口不同，接入時需自行把決策映射為 legal 索引。動作定義見 docs/actions.json。

## 主辦

**多桌排位**請看 [排位裁判部署與連線指南](LEAGUE.md)。使用 league-server.js、league-player.js、league-test.js，提供八人自動配對、斷線重連、逾時判罰和持久排名。此版供受控試賽，沒有常駐的公開裁判。下方為單桌模式。

node referee.js 每場啟動一個本機裁判，預設只監聽 127.0.0.1:8787。私下分配產生的 seats.json 陣列中八把不同的席位憑證。每局結束請關閉該程序。將已完成場次編為 matches.json 陣列，每項包含 match 與依席位順序排列的八個 GitHub 名稱 users。僅在受信任的裁判目錄使用 node standings.js matches.json，核對後只發布 docs/ranking.json。不得把選手提供的分數檔案用來計分。

數值參考 [Riot 19.2](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/)、[Tactics.Tools](https://tactics.tools/info/units) 和 [掉落資料](https://tftez.gg/info/rounds-loot/)。戰鬥、部分增幅、裝備與掉落有近似。本賽季關閉增幅重抽。模擬器以宏觀動作結算，具體買牌、站位等仍由共用規則執行。結果不代表真人排位。非 Riot Games 官方產品。

## 授權

本專案以 MIT 授權條款發布，詳見 [LICENSE](LICENSE)。
This project is released under the MIT License. See [LICENSE](LICENSE).

本專案為非官方同人作品，與 Riot Games 無隸屬關係，亦未獲其認可或背書。Teamfight Tactics 與 TFT 為 Riot Games 的商標。
This is an unofficial fan project and is not affiliated with or endorsed by Riot Games. Teamfight Tactics and TFT are trademarks of Riot Games.
