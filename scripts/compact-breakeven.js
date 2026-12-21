// node scripts/compact-breakeven.js [歷史] [摘要] [cached|input] [實測摘要費 credits]
// 只比較同一級距、其餘 token 都相同的請求。預設摘要費用一般輸入和輸出試算。
import { credits, LIMIT, SOL } from './credits.js';

const [before = '30000', after = '800', kind = 'cached', measured] = process.argv.slice(2);
const history = Number(before);
const summary = Number(after);
if (![before, after].every(x => /^\d+$/.test(x) && Number(x) <= LIMIT) ||
    !['cached', 'input'].includes(kind)) {
  throw new Error('歷史跟摘要用 0 到 ' + LIMIT + ' 的整數，計價方式用 cached 或 input');
}
const fee = measured === undefined
  ? credits(SOL, { input: history, output: summary })
  : Number(measured);
if (!Number.isFinite(fee) || fee < 0 || measured?.trim() === '') {
  throw new Error('摘要費要填非負的 credits');
}

// 用這份定價表最小的計費單位計算，避免剛好整除時多算一次。
const units = n => Math.round(n * 10_000_000);
const saved = units(credits(SOL, { [kind]: history })) - units(credits(SOL, { [kind]: summary }));
console.log(SOL + '，歷史 ' + history + ' → ' + summary + ' token，後續按 ' + kind + ' 計價');
console.log((measured === undefined ? '試算摘要費 ' : '指定摘要費 ') + fee.toFixed(4) + ' credits');
if (saved <= 0) {
  console.log('歷史沒有變短，後續請求省不到這筆錢。');
} else {
  const count = Math.ceil(units(fee) / saved);
  console.log('每次模型請求省 ' + (saved / 10_000_000).toFixed(4) + ' credits');
  console.log('再送 ' + count + ' 次模型請求，省下的錢才夠付摘要費。');
}
