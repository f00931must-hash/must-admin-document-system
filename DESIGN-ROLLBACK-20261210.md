行政文書版型更新（2026-12-10）

修改前程式備份：backup/before-isp-card-rack-20261210
備份 commit：42cfe2b48cdc3984cefe37f86c2c7ced7d5d3a2f

本次僅新增 admin-design.css、admin-design.js，並在 index.html 載入。
新增 ISP 卡片架、集中操作視窗、收合側欄、上方新生／學期切換與超出畫面時拖曳。
其他文書工具共用藍灰、淡綠、淡紫色系。樣式僅適用螢幕，不影響列印與匯出文件。

沒有資料搬移、沒有執行資料寫入、沒有改動 Firebase 規則、AI、儲存、刪除與 Word/Excel 產生程式。
畫面操作按鈕仍呼叫原本已授權的原始按鈕；小幫手沒有的刪除按鈕不會新增。

回復方式：還原 index.html 至上述備份版本，移除這次新增的兩個載入標籤即可停用新介面。
亦可在 GitHub 對本次 PR 的合併 commit 做 Revert，再重新部署 GitHub Pages。
請勿回復或覆寫 Firebase 學生資料，本次備份僅為程式版本備份。

驗證：52 項測試通過；使用本地虛構資料檢查卡片與表單介面，未登入正式系統或操作正式學生資料。
