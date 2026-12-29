# 較大合成檔案測試 v3

本版增加 256 KiB（262144 bytes）及 1 MiB（1048576 bytes）測試；仍不接入正式附件或 Firebase 資料。
檔案由網頁隨機產生，每段 16 KiB，逐段寫入 NAS，再整份讀回並比對內容與 SHA-256。
進度條計算上傳加讀回；PASS 才啟用下載。每段等待回應，沒有自動重送或續傳；失敗後應重新建立測試。

## NAS 更新（保留舊版）

1. 保留 resource-nas-test（停止）與 resource-nas-agent:backup-20261229 映像檔。
2. 先停止 resource-nas-agent-auto。
3. 在 File Station 的 系統附件存放區/nas-test，將原 nas_agent_service.py 改名為 nas_agent_service_v2_backup.py。
4. 從本測試分支下載新的 nas_agent_v3.py 與 nas_agent_service.py，放在 nas-test；保留原 nas_agent_v2.py（v3 需要匯入它）。不要覆蓋其他資料。
5. 維持原命令 python -u /data/nas_agent_service.py、/data 掛載、FILE-TEST 與目前有效的 AGENT_TOKEN，不需要重新建立容器或新增套件。
6. 啟動 resource-nas-agent-auto，記錄應顯示 Connected to test relay v3 與 File mode: True。
7. 重新整理測試網頁，應顯示 v3；輸入 TEST_TOKEN 連線，先選 256 KiB 測試，PASS 後下載，再測 1 MiB。
8. 電腦成功後，電腦中斷連線，再用手機行動網路測試與下載。記錄大小、耗時、PASS／錯誤，勿截金鑰。

更新 Worker 後，舊 NAS v2 程式仍可使用原 4 KiB 按鈕；較大檔案按鈕須搭配 v3，否則可能等待逾時。
程式更新後必須停止再啟動容器，執行中的 Python 不會自行載入新檔案。

## 儲存與失敗處理

- 所有合成檔仍在 /data/nas-poc-files/session-<隨機值>，不接受使用者提供 NAS 路徑。
- 每次程序啟動最多 20 個已完成小檔加較大檔案上傳嘗試；每份較大檔上限 1 MiB，最多 20 個 session。
- 同時只允許一個較大檔上傳。分段亂序、大小或摘要不符會拒絕。
- 寫入完成且摘要一致才轉為 .bin；未完成檔保留 .part，無法透過網頁讀取。
- 上傳中止後，120 秒未收到下一段會在後續較大檔操作時放棄該上傳，再允許新上傳。仍保留 .part；也可重啟測試容器，開啟新 session。
- 同一程序網路重連保留 session；重啟程序後，舊 session 仍在 NAS，但不提供舊檔下載。
- 不提供刪除 API、不自動清空資料夾，不提供任意照片／正式附件上傳。

## 回復 v2

停止 resource-nas-agent-auto，將目前 nas_agent_service.py 改名留存，將 nas_agent_service_v2_backup.py 改回 nas_agent_service.py，再啟動容器。
Worker v3 保留原 4 KiB 操作；必要時可將 Cloudflare 建置分支回復至 backup/nas-poc-before-large-files-20261229，並依原建置流程部署。
Git 備份只保存程式，不等於 NAS 資料備份。回復不需刪除任何合成測試檔。

## 驗證範圍

程式測試使用臨時資料夾、假金鑰與本機中繼服務；不代表 NAS 實機大檔、手機行動網路大檔、整台 NAS 重啟已通過。
較大檔分段讀寫、瀏覽器按鈕流程、進度與下載，需測試通過後再記錄；實機結果另記。
