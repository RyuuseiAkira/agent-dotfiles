import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { buildProfiles, parseChoice } from '../shared/paseo/team.mjs';

const FAMILY = { claude: /claude-opus/, gpt: /ecpa\/gpt-/, agy: /"antigravity\// };

test('a provider that is off appears nowhere, and both modes keep a lead and a reviewer', () => {
  for (const off of [['claude'], ['gpt'], ['agy'], ['claude', 'agy'], ['gpt', 'agy']]) {
    const profiles = buildProfiles(off);
    assert.deepEqual(profiles.map(p => p.id), ['plan', 'build']);
    for (const f of off) assert.doesNotMatch(JSON.stringify(profiles).replaceAll('\\"', '"'), FAMILY[f], `${f} still used`);
    assert.doesNotMatch(profiles.map(p => p.systemPrompt).join(), /undefined/);
    assert.match(profiles[1].systemPrompt, /- Default: provider "/);
  }
});

test('without Claude, Astra leads planning and reviews', () => {
  const [plan, build] = buildProfiles(['claude']);
  assert.equal(plan.model, 'ecpa/gpt-6.3-astra');
  assert.equal(build.model, 'ecpa/gpt-6.2-sol');
  assert.match(build.systemPrompt, /- Default: provider "omp\/ecpa\/gpt-6\.3-astra"/);
});

test('no lead available, or a mistyped option, is refused', () => {
  assert.throws(() => buildProfiles(['claude', 'gpt']), /need GPT or Claude/);
  for (const bad of [['no-cluade'], ['claude'], ['all', 'no-gpt']]) assert.throws(() => parseChoice(bad), /Use: team/);
  assert.deepEqual(parseChoice(['no-claude', 'no-agy']), ['claude', 'agy']);
});

test('without GPT, Opus backs up Helium', () => {
  const [, build] = buildProfiles(['gpt']);
  assert.match(build.systemPrompt, /- Backup, .*claude-opus-5-6/);
  assert.doesNotMatch(buildProfiles()[1].systemPrompt, /- Backup, /);
});

const windows = process.platform === 'win32';

function machine(t, { agy = true, daemon = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "team test's "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin'), home = join(root, 'paseo home'), config = join(home, 'config.json'), calls = join(root, 'calls');
  mkdirSync(bin); mkdirSync(home);
  const stub = (name, code) => {
    const file = join(bin, windows ? `${name}.cmd` : name);
    writeFileSync(file, windows ? `@echo %* >> "%CALLS%"\r\n@exit /b ${code}\r\n` : `#!/bin/sh\necho "$@" >> "$CALLS"\nexit ${code}\n`);
    chmodSync(file, 0o755);
  };
  if (agy) stub('agy', 0);
  stub('paseo', daemon ? 0 : 1);
  const system = windows ? [join(process.env.SystemRoot, 'System32')] : [];
  const env = { ...process.env, PASEO_HOME: home, CALLS: calls };
  for (const key of Object.keys(env)) if (key.toUpperCase() === 'PATH') delete env[key];
  env.PATH = [bin, dirname(process.execPath), ...system].join(delimiter);
  const script = resolve('shared/paseo/team.mjs');
  return {
    root, bin, config, calls, script,
    write: value => writeFileSync(config, JSON.stringify(value), { mode: 0o600 }),
    read: () => JSON.parse(readFileSync(config, 'utf8')),
    node: (path, ...args) => spawnSync(process.execPath, [path, ...args], { env, encoding: 'utf8' }),
    team: args => spawnSync(`"${join(bin, windows ? 'team.cmd' : 'team')}" ${args}`, { env, shell: true, encoding: 'utf8' }),
  };
}

test('setup installs a working command and later runs keep the chosen models', t => {
  const m = machine(t);
  const other = { id: 'mine', name: 'Mine', provider: 'omp' };
  m.write({ version: 1, daemon: { listen: '127.0.0.1:6767', agentProfiles: [other] } });
  assert.equal(m.node(m.script, 'setup', m.bin).status, 0);
  const result = m.team('no-claude');
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(m.calls, 'utf8'), /daemon reload --home .*paseo home/);
  const chosen = m.read();
  assert.equal(chosen.daemon.listen, '127.0.0.1:6767');
  assert.deepEqual(chosen.daemon.agentProfiles[2], other);
  assert.equal(chosen.daemon.agentProfiles[0].model, 'ecpa/gpt-6.3-astra');
  assert.match(m.node(m.script, 'setup', m.bin).stdout, /Nothing changed/);
  assert.deepEqual(m.read(), chosen);
  if (!windows) assert.equal(statSync(m.config).mode & 0o777, 0o600);
});

test('a first setup leaves out Antigravity when agy is missing', t => {
  const m = machine(t, { agy: false });
  m.write({ version: 1 });
  assert.equal(m.node(m.script, 'setup', m.bin).status, 0);
  assert.doesNotMatch(m.read().daemon.agentProfiles[1].systemPrompt, /antigravity/);
});

test('a first setup fills in missing Paseo settings and keeps existing ones', t => {
  const m = machine(t);
  m.write({ version: 1, daemon: { autoArchiveAfterMerge: false }, agents: { providers: { claude: { enabled: true } } } });
  assert.equal(m.node(m.script, 'setup', m.bin).status, 0);
  const { daemon, agents, pluginsEnabled } = m.read();
  assert.equal(daemon.autoArchiveAfterMerge, false);
  assert.equal(agents.providers.claude.enabled, true);
  assert.equal(agents.providers.codex.enabled, false);
  assert.equal(agents.resumeOnStartup, true);
  assert.equal(pluginsEnabled, true);
});

test('Paseo not running, or never started, does not fail setup', t => {
  const m = machine(t, { daemon: false });
  const fresh = m.node(m.script, 'setup', m.bin);
  assert.equal(fresh.status, 0);
  assert.match(fresh.stdout, /Start Paseo once/);
  assert.equal(existsSync(m.config), false);
  m.write({ version: 1 });
  const stopped = m.team('all');
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.match(stopped.stdout, /Restart Paseo/);
  assert.equal(m.read().daemon.agentProfiles.length, 2);
});

test('a linked clone works and a linked config is left alone', { skip: windows && 'needs symlink rights' }, t => {
  const m = machine(t);
  const link = join(m.root, 'clone'), managed = join(m.root, 'managed.json');
  symlinkSync(resolve('.'), link);
  writeFileSync(managed, '{"version":1}');
  symlinkSync(managed, m.config);
  const result = m.node(join(link, 'shared/paseo/team.mjs'), 'all');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /managed by another tool/);
  assert.equal(readFileSync(managed, 'utf8'), '{"version":1}');
});
