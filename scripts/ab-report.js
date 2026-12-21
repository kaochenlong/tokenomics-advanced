// node scripts/ab-report.js [你的紀錄.json]
// 預設是 2026 年 10 月 Copilot CLI 的舊任務。每筆用整次任務的 credits。
// 自己的資料填在 reports/ab.json，不需要修改這支程式。
import { printReport } from './compare.js';

const example = {
  A: {
    label: '全部用 GPT-6.1 Sol',
    runs: [5.97, 6.14, 6.35].map(credits => ({ credits, pass: true })),
  },
  B: {
    label: 'Sol 規劃、Luna 實作',
    runs: [3.64, 3.77, 3.94].map(credits => ({ credits, pass: true })),
  },
};

printReport(['A', 'B'], example, '內建範例（2026 年 10 月 Copilot CLI，舊版任務與驗收）');
