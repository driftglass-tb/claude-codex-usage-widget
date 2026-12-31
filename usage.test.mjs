// Run with: node --test
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = name => fileURLToPath(new URL(name, import.meta.url));
const minutesAgo = n => new Date(Date.now() - n * 60000).toISOString();
const epochIn = minutes => Math.floor(Date.now() / 1000) + minutes * 60;
const quota = (used, minutes, reset) => ({ used_percent: used, window_minutes: minutes, resets_at: reset });

async function temporary(t) {
  const folder = await mkdtemp(join(tmpdir(), 'usage-widget-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return { folder, env: { ...process.env, CODEX_SESSIONS_DIR: join(folder, 'sessions'), CLAUDE_USAGE_CACHE: join(folder, 'usage-cache.json') } };
}

async function writeCodex(env, name, records) {
  const now = new Date();
  const folder = join(env.CODEX_SESSIONS_DIR, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
  await mkdir(folder, { recursive: true });
  const lines = records.map(([timestamp, primary, secondary = null]) =>
    JSON.stringify({ timestamp, type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex', primary, secondary } } }));
  await writeFile(join(folder, `rollout-${name}.jsonl`), `${lines.join('\n')}\n`);
}

async function read(t, env) {
  const probe = createServer().listen(0, '127.0.0.1');
  await new Promise(resolve => probe.once('listening', resolve));
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const reader = spawn(process.execPath, [script('server.mjs')], { env: { ...env, USAGE_WIDGET_PORT: String(port) } });
  t.after(() => reader.kill());
  await new Promise((resolve, reject) => { reader.stdout.once('data', resolve); reader.once('exit', reject); });
  return (await fetch(`http://127.0.0.1:${port}/v1/usage`)).json();
}

function collect(env, input) {
  assert.equal(spawnSync(process.execPath, [script('claude-statusline.mjs')], { env, input: JSON.stringify(input) }).status, 0);
}

test('a newer Codex record without quota data does not hide the last snapshot', async t => {
  const { env } = await temporary(t);
  const time = minutesAgo(10);
  await writeCodex(env, 'native', [[time, quota(36, 10080, epochIn(5000))]]);
  await writeCodex(env, 'other-provider', [[minutesAgo(1), null]]);
  const { codex } = await read(t, env);
  assert.equal(codex.long?.usedPercent, 36);
  assert.equal(codex.fetchedAt, Date.parse(time));
  assert.equal(codex.status, 'available');
});

test('a window whose reset time has passed is not reported as current usage', async t => {
  const { env } = await temporary(t);
  await writeCodex(env, 'native', [[minutesAgo(30), quota(95, 300, epochIn(-5))]]);
  await writeFile(env.CLAUDE_USAGE_CACHE, JSON.stringify({
    fetchedAt: minutesAgo(30),
    rate_limits: { five_hour: { used_percentage: 90, resets_at: epochIn(-5) }, seven_day: { used_percentage: 40, resets_at: epochIn(5000) } },
  }));
  const { claude, codex } = await read(t, env);
  assert.equal(claude.short, null);
  assert.equal(claude.long.usedPercent, 40);
  assert.equal(claude.status, 'available');
  assert.equal(codex.short, null);
  assert.equal(codex.status, 'stale');
});

test('Claude without quota fields is unavailable, not unconfigured, and keeps an earlier snapshot', async t => {
  const { env } = await temporary(t);
  assert.equal((await read(t, env)).claude.status, 'not-configured');
  collect(env, { model: { display_name: 'Example' } });
  assert.equal((await read(t, env)).claude.status, 'missing');
  collect(env, { rate_limits: { five_hour: { used_percentage: 23, resets_at: epochIn(60) } } });
  const saved = await readFile(env.CLAUDE_USAGE_CACHE, 'utf8');
  collect(env, { model: { display_name: 'Example' } });
  collect(env, { rate_limits: {} });
  assert.equal(await readFile(env.CLAUDE_USAGE_CACHE, 'utf8'), saved);
  const { claude } = await read(t, env);
  assert.equal(claude.short.usedPercent, 23);
  assert.equal(claude.status, 'available');
});

test('--once prints the same as the reader, and stops', async t => {
  const { env } = await temporary(t);
  await writeCodex(env, 'native', [[minutesAgo(10), quota(36, 10080, epochIn(5000))]]);
  const { status, stdout } = spawnSync(process.execPath, [script('server.mjs'), '--once'], { env, encoding: 'utf8', timeout: 9000 });
  assert.equal(status, 0);
  const { updatedAt, ...once } = JSON.parse(stdout);
  const { updatedAt: later, ...served } = await read(t, env);
  assert.deepEqual(once, served);
  assert.equal(once.codex.long.usedPercent, 36);
});

for (const [name, mark] of [['without', ''], ['with', '\ufeff']]) {
  test(`Windows PowerShell keeps accents in Claude settings ${name} a byte-order mark`, { skip: process.platform !== 'win32' }, async t => {
    const { folder, env } = await temporary(t);
    const settings = join(folder, '.claude', 'settings.json');
    const run = name => {
      const { status, stderr } = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script(name)],
        { cwd: folder, env: { ...env, USERPROFILE: folder, PSModulePath: undefined }, encoding: 'utf8' });
      assert.equal(status, 0, stderr);
    };
    const load = async () => JSON.parse((await readFile(settings, 'utf8')).replace(/^\ufeff/, ''));
    await mkdir(join(folder, '.claude'));
    await writeFile(settings, mark + JSON.stringify({ note: 'café 日本語' }));

    run('install-claude-statusline.ps1');
    const installed = await load();
    assert.equal(installed.note, 'café 日本語');
    assert.ok(installed.statusLine);

    // Without a backup, uninstalling rewrites the settings instead of restoring them.
    await rm(`${settings}.usage-widget.bak`);
    await writeFile(settings, mark + JSON.stringify(installed));
    run('uninstall-claude-statusline.ps1');
    assert.deepEqual(await load(), { note: 'café 日本語' });
  });
}
