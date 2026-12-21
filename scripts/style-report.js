// node scripts/style-report.js [你的紀錄.json]
// 下列舊資料的 input 包含快取讀、寫。只在這裡依當時的紀錄格式換算。
// 指定自己的 JSON 時，報告直接採用每次觀察到的累計 credits。
import { credits } from './credits.js';
import { printReport } from './compare.js';

function original(label, input, cached, cacheWrite, output, requests) {
  const normal = input - cached - cacheWrite;
  const cost = credits('gpt-6.1-sol', { input: normal, cached, cacheWrite, output }, 'default');
  return { label, runs: [{ input, cached, cacheWrite, output, requests, credits: cost, pass: true }] };
}

const example = {
  A: original('不加規則', 94202, 82850, 11337, 2300, 5),
  B: original('加一行規則', 94291, 83042, 11234, 2189, 5),
  C: original('把 caveman 規則貼進規則檔', 115520, 103642, 11860, 2078, 6),
};
printReport(['A', 'B', 'C'], example, '內建範例（2026 年 10 月 Copilot CLI，GPT-6.1 Sol，依 token 試算）');
