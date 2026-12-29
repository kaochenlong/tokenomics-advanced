// 從乾淨的範本建立同層練習資料夾。只複製課堂檔案，不清除任何舊紀錄。
import { copyFileSync, existsSync, mkdirSync, constants } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const names = process.argv.slice(2);
function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!names.length || names.some(s => !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s))) {
  stop('用英文、數字、底線或連字號命名，例如 node scripts/new-run.js A1 B1');
}
if (existsSync(join(root, 'scripts/credits-cli.js')) || existsSync(join(root, 'test/credits-cli.test.js'))) {
  stop('這份已經做過實作，請從原始範本執行。');
}

const files = {
  '.': ['package.json', 'README.md'],
  '.github': ['copilot-instructions.md'],
  prompts: ['task.txt', 'plan.txt', 'find-credits.txt'],
  tools: ['usage.js', 'ok.jsonl'],
  logs: ['usage-2026-09.log'],
  reports: [
    'ai-usage-2026-09.csv', 'retry.json', 'ab-cli.json', 'style-cli.json', 'search-cli.json',
    'reply-cli.json', 'monthly-cli.json',
  ],
  scripts: [
    'credits.js', 'cache-breakeven.js', 'compact-breakeven.js', 'check-task.js',
    'ab-report.js', 'style-report.js', 'compare.js', 'usage-report.js', 'search-report.js',
  ],
  test: ['credits.test.js', 'reports.test.js'],
};
const targets = names.map(s => join(root, '..', 'tokenomics-' + s));
if (new Set(targets.map(t => t.toLowerCase())).size !== targets.length || targets.some(t => existsSync(t))) {
  stop('資料夾已存在或名稱重複，換個名稱再執行，原本的檔案都會保留。');
}
for (const target of targets) {
  mkdirSync(target);
  for (const [folder, names] of Object.entries(files)) {
    if (folder !== '.') mkdirSync(join(target, folder));
    for (const name of names) {
      copyFileSync(join(root, folder, name), join(target, folder, name), constants.COPYFILE_EXCL);
    }
  }
  console.log('已建立 ' + target);
}
