# v3 較大合成檔案測試（0.3.0）

本版新增 256 KiB 與 1 MiB 合成檔的 16 KiB 分段寫入、讀回、進度與下載驗證。更新與回復步驟見 [LARGE_FILE_TEST.md](LARGE_FILE_TEST.md)；金鑰及交接說明見 [SERVICE_SETUP.md](SERVICE_SETUP.md)。
NAS 需更新 nas_agent_v3.py 與 nas_agent_service.py，保留 nas_agent_v2.py 作為匯入依賴。原 4 KiB 功能仍相容舊代理程式。
程式測試已驗證兩種較大檔案、限制與網頁操作流程；QNAP 實機大檔與手機大檔仍待驗收。下方 v2 紀錄保留供追溯。

# NAS 免費連線與測試檔案概念驗證 v0.2.0

日期：2026-12-29。僅測試用，不是正式附件服務。

## v0.2.0 測試檔案（2026-12-29）
這套共用連線服務將供所有系統使用，目前不接正式資料與 Firebase 權限。v0.1.0 已備份在 backup/nas-poc-before-file-test-20261229；nas_agent.py 保留原樣。
已由使用者截圖確認：雲端部署成功、電腦4 KiB往返PASS 118 ms、手機LTE+ PASS 165 ms、瀏覽器手動重連後PASS 96 ms、NAS程式停止時顯示離線及手動重啟後PASS 61 ms。持續閒置／自動斷線恢復尚未通過；曾出現瀏覽器1006，原因尚未確定。用量與帳號Free方案狀態仍需確認。

新版 nas_agent_v2.py 預設仍只回傳記憶體探測。輸入 FILE-TEST 才允許在 /data/nas-poc-files 建立隨機 session 子資料夾。/data 必須仍只掛載既有 nas-test，勿改成正式附件目錄。每次啟動最多20個合成4096-byte檔案，根目錄最多20個項目後拒絕新增session；不自動刪除或覆蓋任何既有檔案。檔名由NAS程式產生UUID，不接受任意路徑／原始檔名，只允許讀取同一次程式執行已建立的檔案。重啟後舊測試檔保留，不能透過新session下載。拒絕符號連結、非普通檔案與硬連結。

更新操作：
1. 下載 nas_agent_v2.py 到電腦，再透過File Station上傳至原nas-test，保留nas_agent.py。requirements.txt不變（websockets 15.0.1）。
2. 舊NAS測試程式Ctrl+C停止，在Python的 >>> 執行：

       import runpy; runpy.run_path('/data/nas_agent_v2.py', run_name='__main__')

3. 輸入 https://must-nas-connection-poc.f00931-must.workers.dev，再輸入保存的 AGENT_TOKEN（getpass隱藏），接著在模式提示輸入 FILE-TEST。不要將金鑰貼在網址欄。先前截圖中誤貼的測試金鑰已要求更換；不把金鑰收進手冊。
4. 若容器控制台Ctrl+V出現U+0016，用右鍵貼上或手打非機密命令；勿在可見Python命令內硬編碼金鑰。
5. Cloudflare此次提交會觸發獨立Worker建置。等Ready後重新整理測試頁，確認標題v2，填TEST_TOKEN再連線。保留Production workers.dev開啟、Preview關閉；不更動既有其他Worker。
6. 按「建立測試檔 → 存入 NAS → 讀回比對」。PASS代表NAS回報寫入後從檔案讀回、4096 bytes及SHA-256一致。再按「下載已驗證測試檔」取得從NAS讀回的bin檔，不用開啟此二進位檔。
7. File Station到 nas-test/nas-poc-files/session-... 找到回報UUID的.bin檔，大小應4096 bytes；可直接由File Station下載並與網頁下載檔比對SHA-256。Windows PowerShell：Get-FileHash -Algorithm SHA256 '檔案路徑'。這是額外確認實體存檔，不能用記憶體echo的PASS代替。
8. 電腦測試完中斷，手機LTE+使用相同步驟再測。測試檔不含任何學生或正式資料。

本機驗證：原連線／認證／16 KiB限制／重啟測試保留；新增實際Python寫檔讀回整合、任意檔案拒絕、未知ID拒絕、路徑穿越拒絕、符號連結拒絕、既有檔不覆寫、檔案與session數量限制。實際NAS檔案寫入與手機下載仍待使用者操作驗證。
停止／回退：Ctrl+C停v2，改執行原nas_agent.py即可回記憶體測試；舊探測按鈕相容。測試檔保留供核對；本版沒有刪除API。正式整合還需Firebase授權、固定映像／自動啟動、斷線自復、真實附件大小／併發與用量驗證。

## v0.1.0 原始範圍與說明
- 本機 Cloudflare 模擬執行環境驗證通過：身分分流金鑰、錯誤金鑰與跨站來源拒絕、單一連線限制、離線提示、4 KiB 與16 KiB位元組一致、超限拒絕、重新連線。
- 實際 Python 連線程式本機往返與停止／重新啟動驗證通過。
- 尚未驗證：使用者 Cloudflare 部署、實際 Free 方案／額度、校內及4G/5G連線、長時間閒置與網路斷線自動恢復、NAS重新啟動後操作、正式效能。
- 不使用 Firebase，不碰現有 Worker，不讀寫 NAS 檔案；資料只在記憶體往返。沒有正式權限、上傳／下載 API。不能拿本測試服務存正式附件。

## 架構
瀏覽器與NAS測試連線程式各自向新的 must-nas-connection-poc.workers.dev 建立 WebSocket；單一 SQLite-backed Durable Object 協調兩端，採 Hibernation WebSocket API。只有合成測試資料可傳，最大16 KiB。未寫入資料庫、未配置NAS入站連接埠、未掛NAS管理網址。
Cloudflare可見經過中繼的合成內容；這不是端對端加密附件方案。日誌不輸出金鑰或資料內容。使用者頁面可公開載入，但測試連線必須有TEST_TOKEN，NAS端使用不同的AGENT_TOKEN。

## 部署（待實際操作補圖）
保留此獨立測試分支，不合併到行政文書main。
在Cloudflare Workers & Pages建立新應用程式，匯入GitHub儲存庫，根目錄設 /nas-connection-poc，名稱必須 must-nas-connection-poc。
2026-12-29實際介面：建立時未顯示分支選項，第一次預設main並出現 root directory not found。專案建立後到 Settings → Build → Production branch 選 test/nas-free-connection-20261229。確認API token可用（本次名稱nas-poc-build），Enable Preview builds關閉、Disable builds關閉。
若Deployments沒有建立新部署按鈕，在此測試分支提交README變更即可觸發新建置。不要重試舊main建置，也不要為此將測試程式合併到main。
建置命令留空（預設安裝npm依賴），部署命令 npm run deploy。確認是Free方案；若要求升級／付款先停止，不切換付費方案。
wrangler.jsonc會建立RELAY綁定與TestRelay的SQLite命名空間。若介面操作／綁定失敗，保留錯誤畫面排查，不更動既有服務。

部署後新增兩個 Secret：AGENT_TOKEN、TEST_TOKEN；各為獨立隨機32 bytes的64字元十六進位字串。可在自己的Python控制台執行 secrets.token_hex(32) 產生兩次。不得相同、不使用測試程式裡的a/b假金鑰。不要把金鑰貼在聊天、公開repo、網址或教學截圖。保存在既有安全密碼管理方式中。
缺少Secret時/socket會503，這是預設拒絕，不是需要放寬權限。首頁仍可顯示。Secret更新後依Cloudflare畫面重新部署新版本。

也可在受信任電腦用Node.js與Wrangler部署：npm ci；npx wrangler login；npx wrangler secret put AGENT_TOKEN；npx wrangler secret put TEST_TOKEN；npm run deploy。登入憑證不交給他人；不要在本機測試時帶正式Cloudflare Token。

## NAS測試連線程式
只使用既有resource-nas-test測試容器，不加正式掛載。將nas_agent.py和requirements.txt以File Station上傳到nas-test，容器中對應/data。
Python控制台先執行：

    import subprocess, sys
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-r', '/data/requirements.txt'])
    import runpy
    runpy.run_path('/data/nas_agent.py', run_name='__main__')

依提示輸入新測試Worker HTTPS網址，再輸入AGENT_TOKEN（getpass隱藏輸入）。若瀏覽器控制台無法隱藏輸入或出現警告，先停止，不把金鑰貼進可見命令列。Ctrl+C只停止這次測試程式。
此互動執行方式僅作概念驗證，並非正式自動啟動部署。容器重建後依賴可能需重新安裝。正式版應建立固定映像、Secret注入與啟動設定，不靠REPL維運。
程式以協定Ping檢查連線，錯誤後以退避與隨機延遲重試；只回報錯誤種類，不記金鑰。碰到認證錯誤請修正金鑰，勿無限留著重試。

## 使用者測試
1. 校內Chrome開新Worker網址，填TEST_TOKEN，點連線。頁面不持久儲存Token，連線後清空輸入欄。
2. NAS測試連線程式連上後，按「傳送4 KiB測試資料」。必須顯示PASS、內容與SHA-256一致。
3. 手動中斷頁面後重新連線，再測一次。
4. 用NAS控制台Ctrl+C停止連線程式；頁面測試應提示離線或超時，不可顯示PASS。重新執行後應再次PASS。
5. 手機關閉Wi-Fi，4G/5G重做；不要只在學校Wi-Fi測。
6. 保持閒置30分鐘後再測，並在允許的測試窗口驗證NAS網路暫斷、恢復後自動連線。不要為測試中斷辦公室共用網路或重啟整台NAS。
7. 使用既有帳號方案與用量頁觀察增量；未升級、未付款。不以一次PASS宣稱長期免費無限流量。

| 項目 | 實際結果 |
|---|---|
| Free方案可部署 | 待驗證 |
| 校內4KiB | 待驗證 |
| 4G/5G 4KiB | 待驗證 |
| 程式停止／重新執行 | 僅本機通過，NAS待驗證 |
| 實際斷網後自動重連 | 待驗證 |
| 閒置後再傳輸 | 待驗證 |
| 用量增量／既有服務影響 | 待驗證 |

## 維護與停止
README、程式、版本鎖定檔集中在本分支。變更需更新版本與驗證結果，不保存Secret。AGENT_TOKEN只交接給NAS維護者；TEST_TOKEN是測試用暫時共享金鑰，不代表正式老師權限。
測完先中斷測試頁面、Ctrl+C停止NAS程式，停止resource-nas-test即可。Worker留存供驗證或停用；這不影響正式網站。不需刪檔或還原正式資料。測試結束輪替或移除測試Secret。
若Worker無法連線：先查兩個不同Secret、RELAY綁定、Free方案限制、NAS對外WSS是否允許。不要開放NAS管理連接埠，也不要關閉HTTPS驗證。

## 開發測試
npm ci；Python環境 pip install -r requirements.txt。npm test會啟動獨立本機模擬器，依序跑兩項整合測試並停止服務；可用POC_TEST_PYTHON指定Python直譯器。假金鑰a/b只在本機測試環境，不能用於雲端。
本機模擬器固定版本miniflare 4.20251008.0用於回歸測試，Wrangler 4.177.0用於部署；本機模擬不代表雲端相容與學校網路已完成驗證。

## 參考
https://developers.cloudflare.com/durable-objects/best-practices/websockets/
https://developers.cloudflare.com/durable-objects/platform/pricing/
https://developers.cloudflare.com/workers/get-started/dashboard/
