# AI Tokenomics 進階班 v3.8

「AI 經濟學進階班」課程的範例專案。用 GitHub Copilot 做同一個任務，比較不同做法的 token 用量，以及每次通過驗收平均花多少 credits。詳細內容請見課程講義。

## 開始練習

安裝 Node.js 和 VS Code，下載[課堂範本 ZIP](https://github.com/kaochenlong/tokenomics-advanced/archive/refs/heads/main.zip) 並解壓縮。用 VS Code 打開有 `package.json` 的那一層資料夾，在終端機執行 `npm test`。最後幾行會看到 `pass 24`、`fail 0`。

原始範本的 VS Code 標題列跟狀態列是深綠色。`new-run.js` 建立的練習副本沿用你自己的配色。

## 重算練習六、七的費用

這兩行指令會讀取範本裡的實測紀錄。沒有 Copilot 也能跑。

練習六用同一份資料，一次請 Copilot 逐組解釋，一次請它只回兩行。

```bash
node scripts/ab-report.js reports/reply-cli.json
```

練習七用同一份模擬月報，一次貼上整份月報，一次先用程式加總，再貼上結果。

```bash
node scripts/ab-report.js reports/monthly-cli.json
```

如果你的團隊也想安排這門課的企業內訓，歡迎洽詢[五倍學院](https://5xcampus.com)。
