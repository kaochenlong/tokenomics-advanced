// node scripts/cache-breakeven.js [開頭 token 數] [模型] [命中比例]
// 假設第一次整段寫入。之後命中的部分付讀取價，其餘重新寫入。
import { credits, LIMIT, SOL } from './credits.js';

const [size = '10000', model = SOL, hit = '1'] = process.argv.slice(2);
const tokens = Number(size);
const rate = Number(hit);
if (!/^\d+$/.test(size) || tokens < 1 || tokens > LIMIT ||
    !hit.trim() || !(rate >= 0 && rate <= 1)) {
  throw new Error('開頭長度要在 1 到 ' + LIMIT + ' 之間，命中比例要在 0 到 1 之間');
}

const read = Math.round(tokens * rate);
const plain = credits(model, { input: tokens });
const first = credits(model, { cacheWrite: tokens });
const next = credits(model, { cached: read, cacheWrite: tokens - read });
const cost = n => first + (n - 1) * next;
console.log(model + '，開頭 ' + tokens + ' token，後續每次命中 ' + read + ' token');
console.log('請求累計    不快取    有快取（credits）');
for (let n = 1; n <= 4; n++) {
  console.log(String(n).padStart(4) + (n * plain).toFixed(4).padStart(14) + cost(n).toFixed(4).padStart(10));
}

// 以 0.0000001 credit 為單位，避免浮點誤差。剛好相等還不算比較便宜。
const units = c => Math.round(c * 10_000_000);
const saving = units(plain) - units(next);
if (saving <= 0) {
  console.log('照這個命中比例，總成本不會比不快取低。');
} else {
  const n = 2 + Math.floor((units(first) - units(plain)) / saving);
  console.log('累計成本第一次比較低是第 ' + n + ' 次請求。');
}
