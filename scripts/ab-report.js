// 每筆的 credits 填整段對話的累計點數。預設讀取課堂實測，自己的紀錄用下面的指令。
// node scripts/ab-report.js reports/ab.json
import { printReport } from './compare.js';

printReport(['A', 'B'], 'reports/ab-cli.json');
