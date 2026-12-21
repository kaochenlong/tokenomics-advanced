// 範本專用的簡化 CSV。各列是多次一般級距請求的彙總，input 不含 cache_read、cache_write。
// https://docs.github.com/en/billing/reference/billing-reports
// https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/billing
import { readFileSync } from 'node:fs';
import { credits } from './credits.js';

const detail = process.argv[2] === '--user';
const file = (!detail && process.argv[2]) || 'reports/ai-usage-2026-09.csv';
const seats = 10;
const pool = seats * 1900;
const [header, ...rows] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
if (header !== 'date,username,model,input,output,cache_read,cache_write' || !rows.length) {
  throw new Error('請使用範本的七欄格式，至少要有一筆資料');
}

const users = new Map();
const totals = { input: 0, cached: 0, cacheWrite: 0, output: 0 };
for (const [i, line] of rows.entries()) {
  const [date, name, model, ...counts] = line.split(',');
  if (!date || !name?.trim() || counts.length !== 4 || counts.some(n => !/^\d+$/.test(n))) {
    throw new Error('第 ' + (i + 2) + ' 行資料不完整或 token 格式錯誤');
  }
  const [input, output, cached, cacheWrite] = counts.map(Number);
  const usage = { input, cached, cacheWrite, output };
  const cost = credits(model, usage, 'default');
  if (detail && name === process.argv[3]) {
    for (const key of Object.keys(totals)) totals[key] += usage[key];
  }
  const u = users.get(name) ?? { cost: 0, sent: 0, read: 0, written: 0, writeCost: 0, models: new Map() };
  u.cost += cost;
  u.sent += input + cached + cacheWrite;
  u.read += cached;
  u.written += cacheWrite;
  u.writeCost += credits(model, { cacheWrite }, 'default');
  u.models.set(model, (u.models.get(model) ?? 0) + cost);
  users.set(name, u);
}

const fmt = n => Math.round(n).toLocaleString('en-US');
const share = (n, d) => d ? Math.round(n / d * 100) + '%' : '無資料';
if (detail) {
  const name = process.argv[3];
  const u = users.get(name);
  if (!u) {
    console.error('查不到這個帳號，範例用法：node scripts/usage-report.js --user dev07');
    process.exitCode = 1;
  } else {
    console.log(name + ' 一般輸入 ' + fmt(totals.input) + '，命中 ' + fmt(totals.cached) +
      '，寫入 ' + fmt(totals.cacheWrite) + '，輸出 ' + fmt(totals.output));
    console.log('輸入合計 ' + fmt(u.sent) + '，命中率 ' + share(u.read, u.sent));
    console.log('寫入費 ' + u.writeCost.toFixed(2) + ' / 總費用 ' + u.cost.toFixed(2) +
      ' credits（' + share(u.writeCost, u.cost) + '）');
    if (process.argv[4]) {
      const model = process.argv[4];
      console.log('假設各欄用量不變，全部改用 ' + model + '：' +
        credits(model, totals, 'default').toFixed(2) + ' credits');
    }
  }
} else {
  const sorted = [...users].sort((a, b) => b[1].cost - a[1].cost);
  const total = sorted.reduce((s, [, u]) => s + u.cost, 0);
  console.log(file + '（' + rows.length + ' 列，按一般級距試算）');
  console.log('帳號    credits    輸入命中率    寫入 token    各模型佔費用比例');
  for (const [name, u] of sorted) {
    const mix = [...u.models].sort((a, b) => b[1] - a[1])
      .map(([m, c]) => m + ' ' + share(c, u.cost)).join('、');
    console.log(name.padEnd(7) + fmt(u.cost).padStart(8) + share(u.read, u.sent).padStart(12) +
      fmt(u.written).padStart(16) + '    ' + mix);
  }
  console.log('合計 ' + fmt(total) + ' credits，假設 ' + seats + ' 個 Business 席次共用 ' + fmt(pool) +
    '，' + (total > pool ? '超出 ' : '還剩 ') + fmt(Math.abs(pool - total)) + ' credits');
}
