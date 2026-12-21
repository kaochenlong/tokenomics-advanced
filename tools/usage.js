// 只讀本機資料。先看 session.start 的工作目錄，比對成功才往下讀。
// 不輸出提示詞、回答、工具參數或原始錯誤（可能含有檔案內容）。
import { createReadStream, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, relative } from 'node:path';
import { createInterface } from 'node:readline';

const missing = '未提供';
const number = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const points = n => n == null ? missing : String(n / 1e9);
const model = name => typeof name === 'string' && /^[\w.\-/:+]+$/.test(name) ? name : missing;

function sum(rows, key) {
  if (!rows.length || rows.some(row => row[key] == null)) return null;
  return number(rows.reduce((n, row) => n + row[key], 0));
}

function stats(rows) {
  const fields = { input: '輸入', cached: '命中', write: '寫入', output: '輸出' };
  return Object.entries(fields).map(([key, label]) => label + ' ' + (sum(rows, key) ?? missing))
    .join('，') + '，點數 ' + points(sum(rows, 'nano'));
}

function sameProject(path) {
  return typeof path === 'string' && isAbsolute(path) &&
    relative(realpathSync(process.cwd()), realpathSync(path)) === '';
}

// 依檔案內的順序分題。同一筆請求可能有多個 assistant.message。
async function readSession(file, id) {
  const stream = createReadStream(file, { highWaterMark: 4096 });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  const questions = [], calls = new Set(), replies = new Set();
  const result = { id, questions, tools: 0, time: 0 };
  let first = true, sequence = 0, checkpoint, running = false, waitingForCost = false;
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const { type, data, timestamp, agentId } = JSON.parse(line);
      if (first && id && (type !== 'session.start' || !sameProject(data.context?.cwd))) return;
      first = false;
      // 摘要可能只有累計費用。後面若又有人提問，就不能再把差額當成摘要費。
      if (type === 'user.message' || type === 'session.usage_record') {
        waitingForCost = false;
        checkpoint = undefined;
      }
      if (type === 'session.compaction_complete' && data.success) {
        result.compaction = {
          before: checkpoint, input: number(data.preCompactionTokens), output: number(data.postCompactionTokens),
        };
        waitingForCost = true;
        checkpoint = undefined;
      }
      if (type === 'session.usage_checkpoint') {
        checkpoint = number(data.totalNanoAiu);
        if (waitingForCost) result.compaction.after = checkpoint;
        waitingForCost = false;
      }

      if (type === 'user.message' && !agentId) {
        questions.push([]);
        result.time = Date.parse(timestamp);
      }
      if (type === 'assistant.turn_start') running = true;
      if (type === 'assistant.turn_end') running = false;
      if (type === 'tool.execution_start') result.tools++;
      if (type === 'assistant.message' && data.apiCallId) replies.add(data.apiCallId);
      if (type !== 'session.usage_record') continue;

      const u = data.usage ?? {};
      const { usageId, sequence: n } = u.accounting ?? {};
      if (usageId && calls.has(usageId)) { result.incomplete = true; continue; }
      if (usageId) calls.add(usageId);
      if (n != null && n !== sequence + 1) result.incomplete = true;
      sequence++;
      if (!questions.length || agentId) result.incomplete = true;
      questions.at(-1)?.push({
        model: model(u.model), input: number(u.inputTokens), cached: number(u.cacheReadTokens),
        write: number(u.cacheWriteTokens), output: number(u.outputTokens),
        nano: u.aiCreditsStatus === 'complete' ? number(u.copilotUsage?.totalNanoAiu) : null,
      });
    }
  } finally {
    lines.close();
    stream.destroy();
  }
  if (!questions.length) return;
  result.checkpoint = checkpoint;
  // 兩種數字不一致時，不把缺漏的紀錄當成整段對話的費用。
  const total = sum(questions.flat(), 'nano');
  if (checkpoint != null && total != null && checkpoint !== total) result.incomplete = true;
  if (running || questions.some(rows => !rows.length) || [...replies].some(key => !calls.has(key))) {
    result.incomplete = true;
  }
  return result;
}

function heading({ id, questions, time }) {
  const date = Number.isFinite(time) ? new Date(time).toLocaleString('sv-SE') : missing;
  const models = [...new Set(questions.flat().map(r => r.model))];
  return [id, '最後提問 ' + date, questions.length + ' 題', ...models].join('  ');
}

function show(session) {
  const { questions, tools } = session;
  if (session.compaction) {
    const { before, after, input, output } = session.compaction;
    console.log('最近一次摘要前後的紀錄');
    console.log('摘要前  已用空間 ' + (input ?? missing) + '，累計點數 ' + points(before));
    console.log('摘要後  已用空間 ' + (output ?? missing) + '，累計點數 ' + points(after));
    console.log('目前累計點數 ' + points(session.checkpoint));
    return;
  }
  if (session.incomplete) {
    console.log('逐筆用量未提供或不完整。等回答完再查，仍缺資料就記「未提供」。');
    return;
  }
  questions.forEach((rows, i) => {
    const label = '第 ' + (i + 1) + ' 題';
    rows.forEach((row, j) => console.log(label + '第 ' + (j + 1) + ' 筆  ' + row.model + '  ' + stats([row])));
    if (rows.length > 1) console.log(label + '合計  ' + stats(rows));
  });
  const all = questions.flat();
  console.log('整段對話  ' + all.length + ' 筆請求，工具呼叫 ' + tools + ' 次');
  console.log(stats(all));
}

async function main(args) {
  const [option = ''] = args;
  if (option === '--example' && args.length === 1) {
    console.log('課堂實測  2026-12-22 Copilot CLI 1.0.128，問兩次「不用讀檔，只回覆 ok」');
    return show(await readSession(new URL('./ok.jsonl', import.meta.url)));
  }
  const list = option === '--list';
  if (args.length > 1 || (option && !list && !/^[a-f0-9-]{8,36}$/i.test(option))) {
    console.error('用法：node tools/usage.js [--list | 對話代號 | --example]');
    process.exitCode = 1;
    return;
  }
  const root = join(process.env.COPILOT_HOME || join(homedir(), '.copilot'), 'session-state');
  const sessions = [];
  let unreadable = false;
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || !/^[a-f0-9-]{8,36}$/i.test(dir.name)) continue;
    if (option && !list && !dir.name.toLowerCase().startsWith(option.toLowerCase())) continue;
    const file = join(root, dir.name, 'events.jsonl');
    try {
      if (!lstatSync(file).isFile()) continue;
      const session = await readSession(file, dir.name);
      if (session) sessions.push(session);
    } catch (error) {
      if (error.code !== 'ENOENT') unreadable = true;
    }
  }
  if (unreadable) console.error('有紀錄無法讀取。請核對提問時間，找不到這次的紀錄就記「未提供」。');
  sessions.sort((a, b) => b.time - a.time);
  if (!sessions.length) {
    console.log('找不到這個資料夾的對話。確認終端機開在練習副本，或執行 node tools/usage.js --example 看課堂實測。');
    return;
  }
  // 代號只要能區分同一資料夾下的對話即可。
  const prefixes = new Set(sessions.map(s => s.id.slice(0, 8)));
  if (prefixes.size === sessions.length) {
    for (const session of sessions) session.id = session.id.slice(0, 8);
  }
  if (list || (option && sessions.length > 1)) {
    for (const session of sessions) console.log(heading(session));
    return;
  }
  console.log(basename(process.cwd()) + '  ' + heading(sessions[0]));
  if (!option && sessions.length > 1) console.log('要看其他對話，執行 node tools/usage.js --list');
  show(sessions[0]);
}

main(process.argv.slice(2)).catch(() => {
  console.error('無法讀取 Copilot 用量。檢查本機的 session-state 目錄，或執行 node tools/usage.js --example。');
  process.exitCode = 1;
});
