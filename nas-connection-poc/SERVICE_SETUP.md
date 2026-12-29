> v3 更新：256 KiB／1 MiB 分段測試使用 nas_agent_v3.py 與新版 nas_agent_service.py；原 nas_agent_v2.py 保留作為依賴。更新及回復步驟見 [LARGE_FILE_TEST.md](LARGE_FILE_TEST.md)。v3 連線記錄顯示 Connected to test relay v3。下列金鑰與容器命令設定持續適用。

# NAS 測試代理程式自動啟動

這仍是隔離的合成資料測試，不可掛載正式附件資料夾。
保留原 resource-nas-test 容器與原程式，先記錄原設定，再調整或另建測試容器。

## 程式與容器設定

- `/data/nas_agent_service.py`：本次新增的無互動啟動入口。
- `/data/nas_agent_v2.py`：沿用已測試的讀寫及重連程式，必須在同一資料夾。
- 容器內須已安裝 `websockets==15.0.1`。同一容器重啟會保留已安裝套件；換新容器則須重新安裝，或先從既有容器建立映像檔。
- 容器主命令：`python -u /data/nas_agent_service.py`。必須取代互動 Python 主命令，僅從「執行」開額外程序無法達成重啟後自動啟動。
- 不需要發佈任何連接埠；維持原本測試資料夾至 `/data` 的掛載。
- 自動啟動原則選「Unless Stopped／除非停止／保留先前狀態」；確切中文名稱依版本確認。手動停止後不會自行復活；容器原本執行時，NAS 重啟應自動恢復。

在容器環境變數填入（秘密勿貼進 GitHub 或聊天）：

| 名稱 | 值 |
| --- | --- |
| NAS_TEST_URL | https://must-nas-connection-poc.f00931-must.workers.dev |
| AGENT_TOKEN | Cloudflare 中目前有效的 AGENT_TOKEN |
| NAS_TEST_MODE | FILE-TEST |

AGENT_TOKEN 會儲存在容器設定中，可由具容器管理權限的人讀取。TEST_TOKEN 只供瀏覽器，不要填進容器。
缺少或錯誤設定會退出並只記錄一般錯誤，不會跳出輸入提示或輸出秘密。
程式可處理 SIGTERM 正常停止，並沿用 v2 的連線重試；實際網路中斷復原仍需驗收。

## 驗收順序

1. 停止原本互動代理程式，避免兩個代理程式搶同一連線。
2. 啟動服務，記錄應出現 `Connected to test relay v2` 與 `File mode: True`。
3. 網頁建立合成測試檔、讀回比對並下載。
4. 只重啟測試容器，保持不用輸入 URL／金鑰；重新連線網頁，再建立新測試檔並下載。
5. 經使用者安排後，再驗證 NAS 重啟與網路中斷恢復；不要為了驗收逕自重啟整台 NAS。

每次程序啟動會新增一個 session 資料夾，舊檔保留但新程序不提供舊 session 檔案。
上限 20 個 session，每個 session 最多 20 個 4 KiB 合成檔；到上限需人工檢查測試資料，程式不會自動刪除。
要復原則停止服務、恢復原容器命令及互動啟動流程；不要刪除測試資料。

## 2026-12-29 已有證據

- 桌機 4 KiB 傳輸與內容比對通過；手機 LTE 傳輸通過。
- v2 NAS 合成檔寫入、讀回與 SHA-256 比對通過；File Station 確認實體檔案存在。
- 電腦網頁下載成功（截圖）；使用者回報手機行動網路測試已下載成功。
- resource-nas-agent-auto 已實機自動啟動；容器重新啟動後不需輸入金鑰便自行連線。15:34 截圖確認重新啟動後 NAS 寫入／讀回 PASS，另一次 4 KiB 傳輸 PASS（137 ms）。
- 使用者回報 Cloudflare 與 NAS 的 AGENT_TOKEN 均已更換；換鑰後另一次 PASS 尚未提供明確結果。
- 整台 NAS 重開機、實際網路中斷後自動恢復、長時間穩定性尚待實機驗收；接近 30 分鐘的閒置測試結果見後續紀錄。

設定依據：https://www.qnap.com/en-us/how-to/tutorial/article/how-to-use-container-station-3

本機入口測試：`python3 -m unittest discover -s tests -p test_service.py`。


## 交接：金鑰怎麼用

本節適用目前隔離測試版本。金鑰不是老師的登入帳號，也不是將來正式系統的使用者權限。正式接入仍須另外驗證老師及小幫手的身分與附件存取權。

| 金鑰／權杖 | 用途 | 填寫位置 | 交接對象 |
| --- | --- | --- | --- |
| AGENT_TOKEN | 讓 NAS 代理程式連入測試中繼服務 | Cloudflare Worker 的 Production 執行階段 Secret，以及 NAS 容器環境變數；兩邊值必須相同 | 限系統維護者 |
| TEST_TOKEN | 讓瀏覽器進行合成資料測試 | Cloudflare Worker 的 Production 執行階段 Secret，以及測試網頁 TEST_TOKEN 欄位 | 經授權的測試人員 |
| nas-poc-build（建置 API token） | GitHub 推送後建置／部署 Worker | Cloudflare 的 Build 設定，由平台管理 | Cloudflare 維護者；不要填到網頁或 NAS 的 AGENT_TOKEN |

### 首次設定與日常使用

1. 維護者須能管理 Cloudflare 的 must-nas-connection-poc、NAS Container Station，以及程式所在 GitHub 儲存庫；交接管理權限，不必共用私人帳號密碼。
2. AGENT_TOKEN 與 TEST_TOKEN 各產生一把不同的隨機金鑰，格式為 64 個小寫十六進位字元。
3. Cloudflare：開啟 Worker → Settings → Variables and Secrets（執行階段、Production），新增或編輯同名項目，類型設為 Secret，儲存並部署。不要填在 Build variables。
4. NAS：resource-nas-agent-auto 的環境設定中，AGENT_TOKEN 填入同一把代理程式金鑰；NAS_TEST_URL 填測試 HTTPS 網址，NAS_TEST_MODE 填 FILE-TEST。TEST_TOKEN 不放進 NAS。
5. 新容器的命令為 python -u /data/nas_agent_service.py；互動式 -i 及 TTY -t 均取消。掛載測試資料夾至 /data（RW），不發佈連接埠。
6. 開啟容器後，記錄須出現 Connected to test relay v2 與 File mode: True。日常不需重新輸入 AGENT_TOKEN。
7. 瀏覽器開啟測試網址，在 TEST_TOKEN 欄貼入測試金鑰，按「連線」，再按「建立測試檔 → 存入 NAS → 讀回比對」。PASS 後可下載。網頁不保存金鑰，重新整理或換裝置後可能需再次輸入。
8. 目前只允許一個 NAS 代理程式及一個瀏覽器測試端；換電腦或手機測試前，先中斷另一端測試連線。

### 在 Windows 產生金鑰（不顯示在終端）

開啟 PowerShell，執行以下一行。結果直接進剪貼簿，畫面沒有文字輸出是正常的：

```powershell
$b = New-Object byte[] 32; $r = [System.Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($b); $r.Dispose(); (-join ($b | ForEach-Object { $_.ToString("x2") })) | Set-Clipboard
```

貼入對應的 Cloudflare Secret 與 NAS 環境欄位，並存入單位管理的密碼管理工具。產生第二把前先保存第一把。不要把兩把都設成同一個值。完成後可用 Set-Clipboard -Value "" 清除目前剪貼簿；如開啟 Windows 剪貼簿歷程或跨裝置同步，也要檢查並清除該歷程中的金鑰。

### 換鑰與離職交接

- 金鑰出現在截圖、聊天、公開檔案，或持有人離職／不再需要權限時，重新產生對應金鑰。
- 更換 AGENT_TOKEN：
  1. 安排測試中斷時間，保留程式、掛載位置及容器設定，但不要將含秘密的設定上傳公開位置。
  2. 產生新 AGENT_TOKEN，保存到單位的密碼管理工具。
  3. 在 Cloudflare 編輯 AGENT_TOKEN Secret，儲存並部署。
  4. 更新 NAS 容器中的 AGENT_TOKEN。此 QNAP 版本一般「編輯」僅提供名稱、重啟原則等欄位；若不能改環境變數，使用可修改設定的「重新建立」精靈，保留相同命令、測試掛載、映像檔與重啟原則。不要使用跳過設定的「直接重新建立」。依摘要確認新值已填入，勿截圖秘密。
  5. 停止舊代理程式，啟動更新設定的容器，強制建立使用新金鑰的新連線。僅修改 Cloudflare Secret 不代表既有 WebSocket 已立即斷開或重新驗證。
  6. 確認新一輪 Connected 記錄，再從瀏覽器做檔案讀寫測試。出現 PASS 後記錄換鑰日期、負責人及結果，不記錄金鑰值。
- 更換 TEST_TOKEN：更新 Cloudflare 同名 Secret 並部署；中斷現有瀏覽器測試連線，再使用新 TEST_TOKEN 重新連線及測試。NAS 的 AGENT_TOKEN 不必跟著更換。
- 建置 API token 由 Cloudflare 建置設定另行更換，不要拿它取代以上兩把金鑰。
- Cloudflare Secret 儲存後通常無法讀回明文；遺失時重新產生並同步更新對應位置，不要依賴日後從平台取回。
- NAS 環境變數可被容器管理者查看；含環境設定的檢視、匯出或映像檔應按秘密資料保管。離職交接應撤除原維護者的平台存取權，並更新其曾持有的金鑰。

### 常見問題

| 現象 | 檢查方式 |
| --- | --- |
| 容器持續 InvalidStatus 重試 | 檢查 Cloudflare 與 NAS 的 AGENT_TOKEN 是否一致、Production Secret 是否已部署、是否仍有另一個代理程式執行；僅看這個錯誤無法判定單一原因 |
| 網頁連線失敗或代碼 1006 | 確認 TEST_TOKEN、新部署狀態、瀏覽器網路，以及是否已有另一個測試端；1006 本身不代表一定是金鑰錯誤 |
| 網頁顯示 NAS agent is offline | 查看新容器是否執行及最近 Connected 記錄；確認舊容器未搶連線 |
| File mode: False 或檔案操作被拒絕 | 確認 NAS_TEST_MODE 為 FILE-TEST，測試資料夾掛載、權限及 session／檔案數量未達上限 |
| 容器停掉／找不到程式 | 確認 /data 掛載、nas_agent_service.py 與 nas_agent_v2.py 均在 nas-test 同一層，且映像檔已安裝 websockets 套件 |

手冊只使用「填入新的 AGENT_TOKEN／TEST_TOKEN」等佔位文字；不收錄真實金鑰或含金鑰的原始截圖。


## 隔離環境自動重連測試（2026-12-29）

以 websockets 15.0.1、Python 3.12 在本機 loopback 測試，使用假金鑰與臨時資料夾，不連入使用中的 Cloudflare 或 NAS。
連續兩次握手回覆 HTTP 503 後恢復服務，代理程式會按退避間隔自行連入。
寫入 4096-byte 合成檔後強制中斷 socket，代理程式自行重連，能讀回同一 session 檔案且 SHA-256 一致，再完成 probe。
驗證重連不會建立多餘 session；設定檢查與 SIGTERM 清理也通過，共 3 項測試。
這是程式層測試通過，不代表 QNAP 實機網路中斷、整台 NAS 重啟或 30 分鐘閒置已驗收。


## NAS 實機閒置後再操作（2026-12-29）

使用者提供同一網頁記錄：15:43:49 與 16:13:19 均顯示 NAS 寫入／讀回 4096 bytes、SHA-256 一致 PASS，間隔 29 分 30 秒。可記為約 30 分鐘閒置後再操作通過；截圖可見的期間沒有新增中斷或重新連線訊息。16:13 測試檔為 f1fad2a7a7014234b1fc64837137a40d.bin。
這是單次實機結果，不代表整台 NAS 重開機、實際網路中斷、長時間穩定性或較大附件測試已通過。
