// 這支程式獨立驗收學員新加的 CLI。原始範本還沒實作，應該不會通過。
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

function run(model, input, output) {
  const result = spawnSync(process.execPath, [
    'scripts/credits-cli.js', model, '--input', String(input), '--output', String(output),
  ], { encoding: 'utf8', timeout: 5000 });
  if (result.error) throw result.error;
  assert.notEqual(result.status, null, '程式未正常結束');
  return result;
}

function check() {
  for (const path of ['scripts/credits-cli.js', 'test/credits-cli.test.js']) {
    assert.ok(existsSync(path), '缺少 ' + path);
  }
  for (const [model, input, output, expected] of [
    ['gpt-6-luna', 12000, 800, '0.160'],
    ['gpt-6.2-sol', 12000, 800, '3.200'],
    ['gpt-6-luna', 0, 200, '0.010'],
    ['gpt-6.3-astra', 500, 0, '0.400'],
  ]) {
    const result = run(model, input, output);
    assert.equal(result.status, 0, result.stderr || '執行失敗');
    assert.equal(result.stdout.replace(/\r?\n$/, ''), expected,
      model + ' ' + input + '/' + output + ' 應印出 ' + expected + '，實際為 ' + JSON.stringify(result.stdout));
  }
  const invalid = run('gpt-0', 12000, 800);
  assert.notEqual(invalid.status, 0, '模型不存在時應以非零狀態碼結束');
  assert.ok(invalid.stderr.trim(), '模型不存在時應把錯誤寫到 stderr');
}

try {
  check();
  console.log('CLI 驗收通過（4 組金額、1 組未知模型）');
} catch (error) {
  console.error('CLI 驗收失敗：' + error.message);
  process.exitCode = 1;
}
