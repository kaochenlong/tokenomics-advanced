import { readFileSync } from 'node:fs';

// 每列是一整次任務。沒觀察到的指標用 null 或省略，不把缺值當成零。
const fields = {
  input: 'Input', cached: 'Cached', cacheWrite: 'Cache write',
  output: 'Output', requests: '模型請求', tools: '工具呼叫',
};

function sum(values) {
  return values.reduce((a, b) => a + b, 0);
}

export function summarize(runs) {
  if (!Array.isArray(runs) || !runs.length) throw new Error('每組至少要有一筆紀錄');
  for (const run of runs) {
    if (!Number.isFinite(run?.credits) || run.credits < 0 || typeof run.pass !== 'boolean') {
      throw new Error('每筆要有非負的 credits 和布林值 pass');
    }
    for (const key of Object.keys(run)) {
      if (key === 'pass' || key === 'credits') continue;
      if (!Object.hasOwn(fields, key)) throw new Error('不認得這個欄位：' + key);
      const value = run[key];
      if (value != null && (!Number.isSafeInteger(value) || value < 0)) {
        throw new Error(key + ' 要用非負整數或 null');
      }
    }
  }
  const costs = runs.map(x => x.credits);
  const total = sum(costs);
  const passed = runs.filter(x => x.pass).length;
  const averages = {};
  for (const key of Object.keys(fields)) {
    if (runs.every(x => x[key] != null)) averages[key] = sum(runs.map(x => x[key])) / runs.length;
  }
  return {
    costs, passed, total, averages, avg: total / runs.length,
    spread: runs.length > 1 ? Math.max(...costs) - Math.min(...costs) : null,
    perPass: passed ? total / passed : null,
  };
}

function value(x) {
  if (x == null) return '無法計算';
  // 搜尋範例每次不到 0.1 點，多保留幾位小數。
  return x > 0 && x < 0.1 ? String(Number(x.toFixed(8))) : x.toFixed(2);
}

function change(base, current) {
  if (base == null || base === 0 || current == null) return '無法計算';
  const pct = (current / base - 1) * 100;
  return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
}

export function report(data, groups) {
  if (!data || Object.keys(data).length !== groups.length || !groups.every(id => Object.hasOwn(data, id))) {
    throw new Error('資料要有 ' + groups.join('、') + ' 組');
  }
  const results = groups.map(id => {
    const { label, runs } = data[id] ?? {};
    if (typeof label !== 'string' || !label.trim()) throw new Error(id + ' 組缺少 label');
    try {
      return { id, label, ...summarize(runs) };
    } catch (error) {
      throw new Error(id + ' 組：' + error.message);
    }
  });
  const lines = [];
  for (const x of results) {
    lines.push(x.id + ' ' + x.label);
    lines.push('  每次 credits ' + x.costs.map(value).join('、') +
      '，通過 ' + x.passed + '/' + x.costs.length);
    const spread = x.spread == null ? '' : '，最高減最低 ' + value(x.spread);
    lines.push('  合計 ' + value(x.total) + '，平均 ' + value(x.avg) + spread +
      '，每次通過 ' + value(x.perPass));
    const metrics = Object.entries(x.averages).map(([k, v]) => fields[k] + ' ' + Number(v.toFixed(2)));
    if (metrics.length) lines.push('  每次平均 ' + metrics.join('，'));
  }

  const [base, ...others] = results;
  lines.push('相對 A 的變化（負數表示減少）');
  for (const x of others) {
    const items = ['平均 credits ' + change(base.avg, x.avg), '每次通過 ' + change(base.perPass, x.perPass)];
    if (base.averages.output != null || x.averages.output != null) {
      items.push('Output ' + change(base.averages.output, x.averages.output));
    }
    lines.push('  ' + x.id + ' ' + items.join('，'));
  }
  if (results.length === 2 && results.every(x => x.spread != null)) {
    lines.push('兩組平均相差 ' + value(Math.abs(base.avg - others[0].avg)) +
      ' credits，組內最大的起伏 ' + value(Math.max(base.spread, others[0].spread)) + ' credits。');
  }
  if (results.some(x => x.costs.length < 3)) lines.push('有組別少於三次，先看個別結果。');
  if (results.some(x => x.costs.length !== base.costs.length)) lines.push('各組次數不同，先確認是否漏填。');
  return lines.join('\n');
}

export function printReport(groups, defaultFile) {
  const file = process.argv[2] || defaultFile;
  try {
    const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const output = report(data, groups);
    console.log('資料來自 ' + file);
    console.log(output);
  } catch (error) {
    console.error('無法產生報告：' + error.message);
    process.exitCode = 1;
  }
}
