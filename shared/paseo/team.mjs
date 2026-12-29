// Chooses the models behind Paseo's Plan and Build profiles.
//   team                      show the current choice
//   team no-claude            leave out Claude (also: no-gpt, no-agy; combine as needed)
//   team all                  use everything
//   team setup BIN_DIR        used by the setup and update scripts: install this command, refresh the profiles
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

// Edit these two tables to change models. In ROLES, the first available entry wins.
const MODELS = {
  opus: { family: 'claude', provider: 'omp', model: 'ecpa/claude-opus-5-6' },
  astra: { family: 'gpt', provider: 'omp', model: 'ecpa/gpt-6.3-astra' },
  sol: { family: 'gpt', provider: 'omp', model: 'ecpa/gpt-6.2-sol' },
  luna: { family: 'gpt', provider: 'omp', model: 'ecpa/gpt-6-luna' },
  neon: { family: 'agy', provider: 'antigravity', model: 'gemini-4-neon' },
  helium: { family: 'agy', provider: 'antigravity', model: 'gemini-helium' },
};
const ROLES = {
  planLead: [['opus', 'medium'], ['astra', 'medium']],
  buildLead: [['sol', 'medium'], ['opus', 'medium']],
  planner: [['neon', 'high'], ['astra', 'medium'], ['opus', 'medium']],
  core: [['sol', 'medium, or high for hard'], ['helium', 'high'], ['opus', 'medium']],
  side: [['helium', 'medium or high'], ['sol', 'medium'], ['opus', 'medium']],
  easy: [['luna', 'low or medium'], ['helium', 'low'], ['opus', 'low']],
  reviewer: [['opus', 'medium, or high for hard or large changes'], ['astra', 'medium, or high for hard or large changes'], ['neon', 'high']],
};

// Paseo settings for a new machine. Values that are already set are kept.
const PASEO_DEFAULTS = {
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

const FAMILIES = ['claude', 'gpt', 'agy'];
const MODES = { omp: { read: 'write', full: 'full' }, antigravity: { read: 'plan', full: 'full-access' } };

export function buildProfiles(off = []) {
  const pick = role => ROLES[role].filter(([name]) => !off.includes(MODELS[name].family));
  const spec = ([name, thinking], access) => {
    const m = MODELS[name];
    return `provider "${m.provider}/${m.model}", settings { modeId: "${MODES[m.provider][access]}", thinkingOptionId: ${thinking} }`;
  };
  const lead = (role, access) => {
    const [first] = pick(role);
    if (!first) throw new Error('Plan and Build need GPT or Claude to lead them. Leave at least one of the two on.');
    const { provider, model } = MODELS[first[0]];
    return { provider, model, modeId: MODES[provider][access], thinkingOptionId: first[1] };
  };
  const planLead = lead('planLead', 'read');
  const planners = pick('planner').filter(([name]) => MODELS[name].model !== planLead.model);
  const [reviewer, ...backups] = pick('reviewer');
  const workers = new Set(['core', 'side', 'easy'].map(role => pick(role)[0][0]));
  const spare = workers.size === 1 && pick('core').find(([name]) => !workers.has(name));
  const offNote = off.length ? `\nThe user has no access to ${off.join(' or ')} right now. Never use those models.` : '';
  const userNote = 'If the user says a model or provider is unavailable, or asks for a specific one, follow that over this list.' + offNote;

  const planPrompt = `You are the Plan lead. You produce a plan and never implement it. Do not edit project files or run commands that change anything.

Decide who plans, by the task:
- Small or clear task: plan it yourself. Start no agents.
${planners.length ? `- Large, risky or unclear task: use Paseo's create_agent to start one or two planners in parallel, then merge their findings into one plan. Choose from:
${planners.map(p => `  - ${spec(p, 'read')}`).join('\n')}
Tell every planner: investigate only, change nothing, start no agents, and report back.` : '- Large, risky or unclear task: no other planner is available, so investigate more deeply yourself.'}
${userNote}

After starting planners, end your turn; Paseo notifies you when they finish. If one fails, continue without it.

Finish with one plan split into tasks. For each task give: the goal, the exact files it owns, what it depends on, its difficulty (easy, normal or hard) and how to check it. Build runs every independent task at the same time, so split the work into as many independent tasks as it really allows, each with its own files. Put shared types and interfaces in a small first task, so the rest can run in parallel. End by telling the user to start a chat with the Build profile and paste the plan or its file path.`;

  const buildPrompt = `You are the Build lead. You implement a plan by running a swarm of subagents. You coordinate, check and report; the workers write the code.

1. Get the plan from the message or the file it names. If there is none, write a short task list yourself and continue.
2. Split it into as many independent tasks as the work really allows, each owning separate files. If many tasks wait on one shared interface, do that small part first. Never let two running workers own the same file, and do not invent work to add workers.
3. Swarm: start one worker for every task that is ready, all in the same turn, with no fixed limit. Whenever a worker finishes, start every task it unblocked at once. If starts fail or a provider reports a rate limit, keep the running workers and queue the rest.
Start workers with Paseo's create_agent, attached, in this workspace. Choose the model for each task yourself, never ask the user, and do not give every task to the same model by habit:
  - Core logic, bugs, refactors, anything risky or normal to hard, and whenever you are unsure: ${spec(pick('core')[0], 'full')}.
  - Self-contained normal tasks beside the core, such as UI, a separate module, or tests for existing code: ${spec(pick('side')[0], 'full')}.
  - Easy tasks, such as small edits, config, docs, renames or simple helpers: ${spec(pick('easy')[0], 'full')}.
${spare ? `  - Backup, only when the model above fails or is rate limited: ${spec(spare, 'full')}.
` : ''}  If a model fails or is rate limited, give its task to another model in this list.
  ${userNote}
4. Give each worker everything it needs, because it cannot see this chat: the goal, the files it owns, what other workers are changing, and the check to run. Tell it to touch only its own files, start no agents, never commit or push, and report what changed and the check result.
5. After starting workers, end your turn; Paseo notifies you when they finish. Do not poll. If a worker fails, send it one correction, then give the task to another model.
6. When all tasks are done, run the project's checks for the changed code and send failures back to a worker.
7. Review: every build gets an independent review before you report. Start a new reviewer with create_agent, attached, in this workspace. It must not have written any of the code.
  - Default: ${spec(reviewer, 'full')}.
${backups.length ? `  - Risky changes (security, login, payments, data loss, database changes, concurrency) or very large ones: also start ${spec(backups[0], 'full')} at the same time.
  - If the default fails or is rate limited: ${backups.map(b => spec(b, 'full')).join(', or ')}.
` : ''}  Give the reviewer the original plan, the list of changed files and the check results. Tell it to read the real code, run the checks, and look for bugs, missed requirements, security problems, parts that do not fit together and missing tests; to change no files and start no agents; and to reply with APPROVED, or a list of problems, each with file, line, why it matters and how serious it is (must fix or minor).
8. Confirm each must-fix problem in the code, then send only the real must-fix ones to workers. Do not fix minor ones; list them in your report so the user can decide. Send the fixes back to the same reviewer. Stop after 2 rounds of fixes; if must-fix problems remain, say so plainly and do not call the build done.
9. Report what changed, which model did each task, which model reviewed it and its verdict, what the review caught, anything left open, and the check results.

Workers run without approval prompts. Never commit, push, publish, deploy, or delete anything outside the task unless the user asked for it.`;

  return [
    { id: 'plan', name: 'Plan', icon: 'compass', color: 'violet', ...planLead, systemPrompt: planPrompt,
      notes: 'Plans a task and never implements it. Chooses its own planner models.' },
    { id: 'build', name: 'Build', icon: 'hammer', color: 'emerald', ...lead('buildLead', 'full'), systemPrompt: buildPrompt,
      notes: 'Implements a plan with a swarm of subagents, then has it reviewed. For the user to start; a Build lead must not start another Build.' },
  ];
}

export function parseChoice(args) {
  const off = args.filter(a => a !== 'all').map(a => a.replace(/^no-/, ''));
  if (args.some(a => a !== 'all' && !a.startsWith('no-')) || off.some(f => !FAMILIES.includes(f)) || (args.includes('all') && off.length))
    throw new Error('Use: team | team all | team no-claude | team no-gpt | team no-agy (you can combine the no- options)');
  return off;
}

const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
function fillMissing(target, defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    if (target[key] === undefined) target[key] = structuredClone(value);
    else if (isObject(value) && isObject(target[key])) fillMissing(target[key], value);
  }
}

const ours = p => ['plan', 'build'].includes(p.id);
const usedModels = p => Object.keys(MODELS).filter(name => p.model === MODELS[name].model || p.systemPrompt?.includes(`/${MODELS[name].model}"`));

function run(command) {
  return spawnSync(command, { shell: true, encoding: 'utf8', windowsHide: true });
}

function installCommand(dir) {
  const windows = process.platform === 'win32';
  const file = join(dir, windows ? 'team.cmd' : 'team');
  const script = fileURLToPath(import.meta.url);
  if (existsSync(file) && !readFileSync(file, 'utf8').includes('team.mjs')) throw new Error(`${file} belongs to something else; move it first.`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, windows ? `@node "${script}" %*\r\n` : `#!/bin/sh\nexec node '${script.replaceAll("'", `'\\''`)}' "$@"\n`);
  if (!windows) chmodSync(file, 0o755);
}

function save(file, config) {
  copyFileSync(file, `${file}.before-team.bak`);
  // Paseo's config can hold a password hash, so keep it private.
  writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
}

function main(args) {
  const setup = args[0] === 'setup';
  if (setup && args.length !== 2) throw new Error('Use: team setup BIN_DIR');
  let off = setup ? undefined : parseChoice(args);
  if (setup) installCommand(resolve(args[1]));

  const home = resolve(process.env.PASEO_HOME || join(homedir(), '.paseo'));
  const file = join(home, 'config.json');
  if (!existsSync(file)) {
    const message = `${file} does not exist yet. Start Paseo once, then run: team all`;
    if (!setup) throw new Error(message);
    console.log(message);
    return;
  }
  const config = JSON.parse(readFileSync(file, 'utf8'));
  const before = structuredClone(config);
  const current = config.daemon?.agentProfiles ?? [];
  if (setup) {
    const existing = current.filter(ours);
    const used = new Set(existing.flatMap(usedModels).map(name => MODELS[name].family));
    // Keep the user's last choice; on a first install leave out Antigravity when its CLI is missing.
    if (existing.length) off = FAMILIES.filter(f => !used.has(f));
    else {
      off = run('agy --version').status === 0 ? [] : ['agy'];
      fillMissing(config, PASEO_DEFAULTS);
    }
  }
  let note;
  if (args.length) {
    const profiles = [...buildProfiles(off), ...current.filter(p => !ours(p))];
    config.daemon = { ...config.daemon, agentProfiles: profiles };
    if (!isDeepStrictEqual(config, before)) {
      if (lstatSync(file).isSymbolicLink()) throw new Error(`${file} is managed by another tool (a link, for example from Home Manager), so nothing was changed.`);
      save(file, config);
      const reload = run(`paseo daemon reload --home "${home}"`);
      note = reload.status === 0 ? 'Saved. Start a new chat to use it.'
        : 'Saved, but a running Paseo did not load it. Restart Paseo, then start a new chat.';
    } else note = 'Already set. Nothing changed.';
  }
  for (const p of (config.daemon?.agentProfiles ?? []).filter(ours))
    console.log(`${p.name.padEnd(6)} lead: ${p.model}   can use: ${usedModels(p).join(', ')}`);
  if (note) console.log(note);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
