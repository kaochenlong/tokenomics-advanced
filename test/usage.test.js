import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../tools/usage.js', import.meta.url));

// 除了 --example 的課堂紀錄，下列都是模擬事件。測試不會讀使用者的對話。
const question = { type: 'user.message', timestamp: '2026-01-01T10:10:10Z', data: { content: 'PRIVATE_PROMPT' } };
const call = (n, fields = {}) => ({
  type: 'session.usage_record',
  data: { usage: {
    accounting: { sequence: n, usageId: 'id' + n }, model: 'model-' + n,
    inputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 100, outputTokens: 3,
    aiCreditsStatus: 'complete', copilotUsage: { totalNanoAiu: 123456 }, ...fields,
  } },
});

function setup(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), '用量測試 ')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, 'tokenomics-Cache');
  mkdirSync(cwd);
  function save(id, events, dir = cwd) {
    const folder = join(home, 'session-state', id);
    mkdirSync(folder, { recursive: true });
    const start = { type: 'session.start', data: { context: { cwd: dir } } };
    const lines = [start, ...events].map(e => typeof e === 'string' ? e : JSON.stringify(e));
    writeFileSync(join(folder, 'events.jsonl'), lines.join('\r\n'));
  }
  function run(...args) {
    const r = spawnSync(process.execPath, [script, ...args], {
      cwd, env: { ...process.env, COPILOT_HOME: home }, encoding: 'utf8',
    });
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE_|SECRET/);
    return r;
  }
  return { run, save, home };
}

test('離線範例能重現兩筆實測，不把快取命中平均分配', t => {
  const r = setup(t).run('--example');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /第 1 題第 1 筆.*輸入 17491，命中 0，寫入 17488，輸出 5，點數 4.3776/);
  assert.match(r.stdout, /第 2 題第 1 筆.*輸入 17536，命中 17488，寫入 45，輸出 5，點數 0.19173/);
  assert.match(r.stdout, /輸入 35027，命中 17488，寫入 17533，輸出 10，點數 4.56933/);
});

test('只查同一路徑，依最後提問時間排序，可以回頭指定一筆', t => {
  const { save, run, home } = setup(t);
  save('11111111', [{ ...question, timestamp: '2026-01-02T00:00:00Z' }, call(1)]);
  save('22222222', [question, call(1, { model: 'older' })]);
  save('33333333', [question, call(1, { model: 'SECRET' })], home);
  const latest = run();
  assert.equal(latest.status, 0);
  assert.match(latest.stdout, /11111111/);
  assert.doesNotMatch(latest.stdout, /older/);
  assert.match(run('--list').stdout, /11111111.*\n22222222/);
  assert.match(run('22222222').stdout, /older/);
  assert.match(run('33333333').stdout, /找不到/);
  assert.notEqual(run('../outside').status, 0);
});

test('一題可以有多筆請求，回覆片段與累計不能重複收費', t => {
  const { save, run } = setup(t);
  const reply = { type: 'assistant.message', data: { apiCallId: 'id1', content: 'PRIVATE_REPLY' } };
  save('aaaa1111', [question, call(1), reply, reply, { type: 'tool.execution_start', data: { arguments: 'PRIVATE_TOOL' } },
    call(2, { cacheReadTokens: 80, cacheWriteTokens: 20 }),
    { type: 'session.shutdown', data: { totalNanoAiu: 246912 } }, question, call(3)]);
  const out = run().stdout;
  assert.match(out, /第 1 題第 2 筆.*命中 80/);
  assert.match(out, /第 1 題合計.*輸入 240.*點數 0.000246912/);
  assert.match(out, /第 2 題第 1 筆.*model-3/);
  assert.match(out, /整段對話  3 筆請求，工具呼叫 1 次/);
  assert.match(out, /輸入 360.*點數 0.000370368/);
});

test('實際的零保留，少一欄只讓那一欄的合計留白，部分點數不當成全額', t => {
  const { save, run } = setup(t);
  save('11111111', [question, call(1), call(2, { cacheReadTokens: undefined, aiCreditsStatus: 'partial' })]);
  const out = run().stdout;
  assert.match(out, /第 1 題第 1 筆.*命中 0/);
  assert.match(out, /第 1 題第 2 筆.*命中 未提供.*點數 未提供/);
  assert.match(out, /輸入 240，命中 未提供，寫入 200，輸出 6，點數 未提供/);
});

test('沒有逐筆用量、紀錄重複、漏了一筆或合計對不起來，就不列整段加總', t => {
  const { save, run } = setup(t);
  const cases = [[], [{ type: 'assistant.turn_start' }, call(1)], [call(1), call(1)], [call(1), call(3)], [call(1), question],
    [call(1), { type: 'session.usage_checkpoint', data: { totalNanoAiu: 999999 } }],
    [call(1), { type: 'assistant.message', data: { apiCallId: 'id2' } }]];
  cases.forEach((events, i) => {
    const id = 'eeeeeee' + i;
    save(id, [question, ...events]);
    const out = run(id).stdout;
    assert.match(out, /未提供/);
    assert.doesNotMatch(out, /整段對話/);
  });
});

test('做過摘要，不能只用一般請求加總', t => {
  const { save, run } = setup(t);
  const compact = { type: 'session.compaction_complete',
    data: { success: true, preCompactionTokens: 5000, postCompactionTokens: 800 } };
  const cost = n => ({ type: 'session.usage_checkpoint', data: { totalNanoAiu: n * 1e9 } });
  save('abababab', [question, call(1), cost(3), compact, cost(5), question, call(2), cost(6)]);
  const out = run().stdout;
  assert.match(out, /摘要前  已用空間 5000，累計點數 3/);
  assert.match(out, /摘要後  已用空間 800，累計點數 5/);
  assert.match(out, /目前累計點數 6/);
  save('cccccccc', [question, call(1), cost(3), compact, question, call(2), cost(6)]);
  assert.match(run('cccccccc').stdout, /摘要後  已用空間 800，累計點數 未提供/);
  assert.doesNotMatch(out, /整段對話/);
});

test('沒有紀錄或有損壞的行都不補 0，錯誤訊息不印出原文', t => {
  const { save, run } = setup(t);
  assert.match(run().stderr, /--example/);
  save('f0f0f0f0', [question, call(1), '{"content":"PRIVATE_DATA']);
  const r = run();
  assert.match(r.stderr, /無法讀取/);
  assert.match(r.stdout, /--example/);
  assert.doesNotMatch(r.stdout, /整段對話/);
});

test('課堂副本包含用量程式和離線紀錄，搜尋練習的答案仍是九個檔案', t => {
  const { home } = setup(t);
  const name = 'test-' + process.pid;
  const dir = join(home, 'template');
  const target = join(home, 'tokenomics-' + name);
  const root = fileURLToPath(new URL('../', import.meta.url));
  const files = ['scripts', 'test', 'tools', 'logs', 'prompts', 'reports', '.github', 'package.json', 'README.md'];
  mkdirSync(dir);
  for (const f of files) cpSync(join(root, f), join(dir, f), { recursive: true });
  function run(cwd, ...args) {
    const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  }
  run(dir, 'scripts/new-run.js', name);
  assert.match(run(target, 'tools/usage.js', '--example'), /點數 4.56933/);
  assert.match(run(target, 'scripts/search-report.js'), /共 9 個/);
  const reply = run(target, 'scripts/ab-report.js', 'reports/reply-cli.json');
  assert.match(reply, /每次通過 -31\.0%，Output -56\.9%/);
  const monthly = run(target, 'scripts/ab-report.js', 'reports/monthly-cli.json');
  assert.match(monthly, /每次通過 -46\.5%，Output -75\.3%/);
  for (const report of [reply, monthly]) {
    assert.equal(report.match(/通過 3\/3/g)?.length, 2);
  }
});
