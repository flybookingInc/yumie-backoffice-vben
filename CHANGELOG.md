# Changelog

Yumie 後台（yumie-backoffice）的使用者可見變更。最新的在最上面。

## [Unreleased]

## [2026-11-29]

### Changed

- 安全性：Content-Security-Policy 由「只回報」改為強制，不在白名單的來源會被瀏覽器擋下。白名單補上 Firebase 登入元件（apis.google.com、正式與測試的 firebaseapp.com）和 Google 連線偵測圖（cleardot.gif）；違規回報會附上被擋內容的片段（report-sample）。

## [2026-11-16]

### Fixed

- 專案（方案）頁：切換「狀態」開關後，畫面不再跳回最上面。現在只更新那一列，不重抓整張表。
- 專案、房型、合作夥伴頁：儲存、刪除、啟用或停用後重抓列表時不再清空表格，捲動位置會保留。
