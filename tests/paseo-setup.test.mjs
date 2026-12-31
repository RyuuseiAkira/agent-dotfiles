import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../shared/paseo/setup.mjs', import.meta.url));

test('setup adds defaults without creating profiles or touching existing ones', t => {
  const home = mkdtempSync(join(tmpdir(), 'paseo setup '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const file = join(home, 'config.json');
  const run = () => {
    const result = spawnSync(process.execPath, [script], { env: { ...process.env, PASEO_HOME: home, Path: '', PATH: '' }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  run();
  assert.equal(existsSync(file), false);
  for (const profiles of [undefined, [{ id: 'mine', name: 'Mine', provider: 'omp' }]]) {
    writeFileSync(file, JSON.stringify({ daemon: { autoArchiveAfterMerge: false, agentProfiles: profiles } }));
    run();
    const saved = readFileSync(file, 'utf8');
    const config = JSON.parse(saved);
    assert.deepEqual(config.daemon.agentProfiles, profiles);
    assert.equal(config.daemon.autoArchiveAfterMerge, false);
    assert.equal(config.agents.providers.omp.enabled, true);
    run();
    assert.equal(readFileSync(file, 'utf8'), saved);
  }
});
