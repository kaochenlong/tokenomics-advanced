import { test } from 'node:test';
import assert from 'node:assert/strict';
import { credits, prices, usd } from '../scripts/credits.js';

test('範本的六個模型，送 12000、回 800', () => {
  for (const [model, expected] of Object.entries({
    'gpt-6-luna': '0.160', 'gpt-6.1-terra': '1.600', 'gpt-6.2-sol': '3.200',
    'gpt-6.3-astra': '12.800', 'gpt-6.1-sol': '3.200', 'gpt-6-astra': '16.000',
  })) {
    assert.equal(credits(model, { input: 12000, output: 800 }).toFixed(3), expected);
  }
});

test('一般輸入、命中、寫入、輸出分開算一次', () => {
  assert.equal(credits('gpt-6.2-sol', { input: 5000, cached: 10000, cacheWrite: 4000, output: 500 }).toFixed(3), '2.600');
  assert.equal(usd('gpt-6-luna', {}), 0);
});

test('每一筆請求用輸入總量決定級距，剛好 272K 仍用一般價', () => {
  assert.equal(credits('gpt-6.2-sol', { input: 272000, output: 800 }).toFixed(4), '55.2000');
  assert.equal(credits('gpt-6.2-sol', { input: 272001, output: 800 }).toFixed(4), '110.0004');
  assert.equal(credits('gpt-6.2-sol', { input: 200000, cached: 70000, cacheWrite: 2001, output: 800 }).toFixed(4), '83.6005');
  assert.deepEqual(prices('gpt-6.3-astra', 'long'), { input: 16, cached: 0.8, cacheWrite: 20, output: 60 });
});

test('一百萬個命中 token，分次用一般價和單筆長請求分開算', () => {
  const usage = { cached: 1_000_000 };
  assert.equal(credits('gpt-6.1-sol', usage, 'default'), 10);
  assert.equal(credits('gpt-6.1-sol', usage), 20);
});

test('未知模型、未知級距、非整數或負的 token 數會報錯', () => {
  for (const name of ['gpt-0', 'constructor']) assert.throws(() => credits(name, {}), /定價表沒有/);
  assert.throws(() => credits('gpt-6-luna', {}, 'auto'), /級距/);
  for (const input of [NaN, -1, 0.5, '100', null]) assert.throws(() => credits('gpt-6-luna', { input }), /非負整數/);
});
