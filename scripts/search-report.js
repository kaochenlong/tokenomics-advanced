// 不呼叫模型，直接讀取這份範本。比對的是行數，不能當成 token 數。
import { readFileSync, readdirSync } from 'node:fs';

function matches(file) {
  return readFileSync(file, 'utf8').split(/\r?\n/).filter(line => /credits/i.test(line)).length;
}

const files = readdirSync('scripts').filter(name => name.endsWith('.js')).sort();
const hits = files.map(name => 'scripts/' + name).filter(file => matches(file) > 0);
console.log('logs/usage-2026-09.log 裡有 ' + matches('logs/usage-2026-09.log') + ' 行符合');
console.log('scripts/ 裡符合的 .js 檔案共 ' + hits.length + ' 個');
console.log(hits.join('\n'));
