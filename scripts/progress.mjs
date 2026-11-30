// Safe, locked updates to progress/status.json (the agents run in parallel).
// Usage:
//   node scripts/progress.mjs --agent platform --kind write --text "src/env.ts"
//     [--task 0.2] [--state doing] [--percent 40] [--files a.ts,b.ts] [--note "one line"]
//     [--agent-state idle|working|waiting|blocked|done] [--phase "1 Foundation"] [--request "text"]
import { mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const KINDS = ['read', 'write', 'edit', 'bash', 'test', 'gate', 'blocked', 'note'];
const AGENTS = ['platform', 'experience', 'orchestrator'];
const STATES = ['todo', 'doing', 'done', 'blocked'];

const { values: a } = parseArgs({
  options: Object.fromEntries(
    ['agent', 'kind', 'text', 'task', 'state', 'percent', 'files', 'note', 'agent-state', 'phase', 'request'].map(
      (name) => [name, { type: 'string' }],
    ),
  ),
});

function fail(message) {
  console.error(`progress: ${message}`);
  process.exit(1);
}

if (!AGENTS.includes(a.agent)) fail(`--agent must be one of ${AGENTS.join('|')}`);
if (a.text && !KINDS.includes(a.kind)) fail(`--kind must be one of ${KINDS.join('|')}`);
if (a.state && !STATES.includes(a.state)) fail(`--state must be one of ${STATES.join('|')}`);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'progress', 'status.json');
const lock = `${file}.lock`;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

for (let attempt = 0; ; attempt += 1) {
  try {
    mkdirSync(lock);
    break;
  } catch {
    try {
      if (Date.now() - statSync(lock).mtimeMs > 10_000) rmdirSync(lock);
    } catch {
      // Lock vanished between calls; retry.
    }
    if (attempt > 200) fail('could not acquire lock');
    sleep(50);
  }
}

let error;
try {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const now = new Date().toISOString();
  const tasks = data.phases.flatMap((phase) => phase.tasks);

  if (a.task) {
    const task = tasks.find((t) => t.id === a.task);
    if (!task) throw new Error(`unknown task ${a.task}`);
    if (a.state) task.state = a.state;
    if (a.state === 'done') task.percent = 100;
    if (a.percent !== undefined) task.percent = Math.max(0, Math.min(100, Number(a.percent) || 0));
    if (a.files !== undefined) task.files = a.files.split(',').filter(Boolean).slice(0, 5);
    if (a.note !== undefined) task.note = a.note;
    task.updatedAt = now;
  }
  if (data.agents[a.agent]) {
    if (a['agent-state']) data.agents[a.agent].state = a['agent-state'];
    if (a.text) data.agents[a.agent].step = `${a.kind} ${a.text}`;
  }
  if (a.request) data.requests.push({ t: now, from: a.agent, text: a.request, state: 'open' });
  if (a.text) data.log = [...data.log, { t: now, agent: a.agent, kind: a.kind, text: a.text }].slice(-200);

  if (a.phase) data.overall.phase = a.phase;
  data.overall.percent = Math.round(tasks.reduce((sum, t) => sum + t.percent, 0) / Math.max(1, tasks.length));
  data.overall.updatedAt = now;

  const temp = `${file}.tmp`;
  writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`);
  for (let attempt = 0; ; attempt += 1) {
    try {
      renameSync(temp, file);
      break;
    } catch (cause) {
      // Windows refuses the rename while the monitor server is reading the file.
      if (attempt > 40) throw cause;
      sleep(50);
    }
  }
} catch (cause) {
  error = cause;
} finally {
  rmdirSync(lock);
}
if (error) fail(error.message);
