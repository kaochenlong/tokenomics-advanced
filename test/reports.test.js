import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { report, summarize } from '../scripts/compare.js';

function run(name, ...args) {
  const result = spawnSync(process.execPath, ['scripts/' + name + '.js', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('固定開頭放大五倍，全部命中還是在第二次回本', () => {
  assert.match(run('cache-breakeven'), /第 2 次/);
  assert.match(run('cache-breakeven', '50000', 'gpt-6-luna'), /第 2 次/);
});

test('剩下的開頭都要重寫時，低命中率可能不會回本', () => {
  assert.match(run('cache-breakeven', '10000', 'gpt-6.2-sol', '0.2'), /不會比不快取低/);
  assert.match(run('cache-breakeven', '10000', 'gpt-6.2-sol', '0.25'), /第 7 次/);
});

test('摘要費的三個情境，用模型請求數計算', () => {
  assert.match(run('compact-breakeven'), /再送 24 次/);
  assert.match(run('compact-breakeven', '5000'), /再送 43 次/);
  assert.match(run('compact-breakeven', '5000', '800', 'input'), /再送 3 次/);
});

test('能代入量到的摘要費，歷史沒縮短時不做除法', () => {
  // reports/compact-cli.txt 的摘要費為 6.71023 − 4.17215 點。
  assert.match(run('compact-breakeven', '9735', '5583', 'cached', '2.53808'), /再送 62 次/);
  assert.match(run('compact-breakeven', '9735', '5583', 'input', '2.53808'), /再送 4 次/);
  assert.match(run('compact-breakeven', '5000', '800', 'cached', '0.42'), /再送 10 次/);
  assert.match(run('compact-breakeven', '800', '800'), /沒有變短/);
  assert.match(run('compact-breakeven', '500', '800'), /沒有變短/);
});

test('每個通過結果的成本包含失敗嘗試', () => {
  assert.match(run('ab-report', 'reports/retry.json'), /平均 credits -33.3%，每次通過 \+100.0%/);
  assert.equal(summarize([{ credits: 4, pass: false }, { credits: 2, pass: true }]).perPass, 6);
});

test('零通過、零成本與兩組次數不同，不輸出無限大、NaN 或假省幅', () => {
  const A = { label: '甲', runs: [{ credits: 0, pass: true }] };
  const B = { label: '乙', runs: [{ credits: 2, pass: false }, { credits: 2, pass: false }] };
  const result = report({ A, B }, ['A', 'B']);
  assert.match(result, /通過 0\/2/);
  assert.match(result, /平均 credits 無法計算，每次通過 無法計算/);
  assert.match(result, /各組次數不同/);
  assert.doesNotMatch(result, /Infinity|NaN/);
});

test('實測的累計費用直接採用，遺漏的 token 不補零也不以局部樣本求平均', () => {
  const x = summarize([
    { credits: 1.23, input: 1000, output: 30, requests: 3, pass: true },
    { credits: 2.77, input: null, output: 10, requests: 1, pass: false },
  ]);
  assert.equal(x.total, 4);
  assert.deepEqual(x.averages, { output: 20, requests: 2 });
});

test('只有空白表格、欄位拼錯或數字格式不對，不能當成完成的報告', () => {
  for (const runs of [[], [{ credits: 1 }], [{ credits: 1, pass: 'false' }],
    [{ credits: null, pass: false }], [{ credits: -1, pass: true }],
    [{ credits: 1, pass: true, outpt: 2 }], [{ credits: 1, pass: true, output: -1 }]]) {
    assert.throws(() => summarize(runs));
  }
});

test('課堂實測報告可重算，搜尋重試會改變成本的排名', () => {
  assert.match(run('ab-report'), /每次通過 -59.1%/);
  const style = run('style-report');
  assert.match(style, /Output -14.4%/);
  const search = run('ab-report', 'reports/search-cli.json');
  assert.ok(search.includes('每次通過 0.0852575'));
  assert.ok(search.includes('平均 credits -34.4%，每次通過 +31.2%'));
});

test('模擬的團隊報表採一般級距，按總 token 加權，最後才四捨五入', () => {
  const text = run('usage-report');
  assert.match(text, /221 列/);
  assert.match(text, /dev07\s+2,410\s+55%\s+8,855,442/);
  assert.match(text, /合計 17,631 credits.*還剩 1,369/);
  assert.match(run('usage-report', '--user', 'dev07'), /寫入費 2213.86 .*（92%）/);
  assert.match(run('usage-report', '--user', 'dev03', 'gpt-6.2-sol'), /714.74 credits/);
});

test('搜尋的參考答案只列出 scripts/，另外計算 log 符合的行數', () => {
  const text = run('search-report');
  assert.match(text, /1500 行/);
  assert.match(text, /scripts\/credits.js/);
  assert.doesNotMatch(text, /^(test|prompts|reports)\//m);
});
