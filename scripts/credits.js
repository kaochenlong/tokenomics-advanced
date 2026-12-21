// GitHub Copilot，2026-12-21。每百萬 token 的美金單價。
// https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing

export const PRICING = {
  'gpt-6-luna':    { input: 0.10,  cached: 0.01, cacheWrite: 0.125, output: 0.50 },
  'gpt-6.1-terra': { input: 1.00,  cached: 0.05, cacheWrite: 1.25,  output: 5.00 },
  'gpt-6.2-sol':   { input: 2.00,  cached: 0.10, cacheWrite: 2.50,  output: 10.00 },
  'gpt-6.3-astra': { input: 8.00,  cached: 0.40, cacheWrite: 10.00, output: 40.00 },
  // 2026 年 10 月的實驗和 9 月的模擬報表仍用原本的模型。
  'gpt-6.1-sol':   { input: 2.00,  cached: 0.10, cacheWrite: 2.50,  output: 10.00 },
  'gpt-6-astra':   { input: 10.00, cached: 1.00, cacheWrite: 12.50, output: 50.00 },
};

// 這六個模型的長 context 倍數相同。練習用 272,000 當 272K。
export const LIMIT = 272_000;
export const SOL = 'gpt-6.2-sol';

export function prices(model, tier = 'default') {
  if (!Object.hasOwn(PRICING, model)) throw new Error('定價表沒有這個模型：' + model);
  const p = PRICING[model];
  if (tier === 'default') return p;
  if (tier !== 'long') throw new Error('未知級距：' + tier);
  return { input: p.input * 2, cached: p.cached * 2, cacheWrite: p.cacheWrite * 2, output: p.output * 1.5 };
}

// input 只放一般輸入。命中和寫入另外列，三欄不能重複算。
// 預設算單一請求。已知級距的彙總資料要明確指定 tier。
export function usd(model, usage, tier) {
  const { input = 0, cached = 0, cacheWrite = 0, output = 0 } = usage;
  const sent = input + cached + cacheWrite;
  for (const n of [input, cached, cacheWrite, output, sent]) {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('token 數必須是非負整數');
  }
  const p = prices(model, tier ?? (sent > LIMIT ? 'long' : 'default'));
  return (input * p.input + output * p.output + cached * p.cached + cacheWrite * p.cacheWrite) / 1_000_000;
}

export function credits(model, usage, tier) {
  return usd(model, usage, tier) * 100;
}
