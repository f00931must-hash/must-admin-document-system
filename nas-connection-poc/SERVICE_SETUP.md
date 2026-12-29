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
- 自動啟動、NAS 重開機、網路中斷後自動恢復、長時間穩定性尚待實機驗收。

設定依據：https://www.qnap.com/en-us/how-to/tutorial/article/how-to-use-container-station-3

本機入口測試：`python3 -m unittest discover -s tests -p test_service.py`。
