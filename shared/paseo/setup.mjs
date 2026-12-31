import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const defaults = {
  pluginsEnabled: true,
  daemon: { autoArchiveAfterMerge: true, tools: { groups: { browser: true } } },
  agents: {
    resumeOnStartup: true,
    skills: { selection: { mode: 'all' } },
    providers: {
      claude: { enabled: false }, codex: { enabled: false }, omp: { enabled: true },
      antigravity: { enabled: true, shownModels: ['gemini-pro-orchestrator-neon', 'gemini-helium', 'gemini-4-neon'] },
    },
  },
};

const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
function fillMissing(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (target[key] === undefined) target[key] = value;
    else if (isObject(value) && isObject(target[key])) fillMissing(target[key], value);
  }
}

const home = resolve(process.env.PASEO_HOME || join(homedir(), '.paseo'));
const file = join(home, 'config.json');
if (!existsSync(file)) {
  console.log('Start Paseo once, then rerun setup to apply its defaults.');
} else {
  const original = JSON.parse(readFileSync(file, 'utf8'));
  const config = structuredClone(original);
  fillMissing(config, defaults);
  if (!isDeepStrictEqual(config, original)) {
    if (lstatSync(file).isSymbolicLink()) throw new Error(`${file} is managed by another tool; it was not changed.`);
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    renameSync(temp, file);
    const reload = spawnSync('paseo', ['daemon', 'reload'], {
      env: { ...process.env, PASEO_HOME: home }, shell: process.platform === 'win32', windowsHide: true,
    });
    if (reload.status !== 0) console.log('Paseo defaults saved. Restart Paseo to load them.');
  }
}
