import assert from 'node:assert/strict';
import { test } from 'node:test';
import { switchModel } from '../shared/paseo/model-switch/client/switch.ts';

function chat(provider, model, thinking) {
  const agent = { provider, model, thinking };
  return {
    agent,
    setModel: async id => { agent.model = id; agent.thinking = 'low'; }, // a new model resets thinking
    setThinking: async id => { agent.thinking = id; },
  };
}

test('switching goes build, plan, build with each model\'s own thinking level', async () => {
  const c = chat('omp', 'ecpa/gpt-6.2-sol', 'medium');
  await switchModel(c);
  assert.deepEqual(c.agent, { provider: 'omp', model: 'ecpa/claude-opus-5-6', thinking: 'high' });
  await switchModel(c);
  assert.deepEqual(c.agent, { provider: 'omp', model: 'ecpa/gpt-6.2-sol', thinking: 'medium' });
});

test('any other OMP model goes to the plan model', async () => {
  const c = chat('omp', 'ecpa/gpt-6.3-astra', 'max');
  await switchModel(c);
  assert.equal(c.agent.model, 'ecpa/claude-opus-5-6');
});

test('chats of other providers are left alone', async () => {
  const c = chat('claude', 'opus', 'high');
  await switchModel(c);
  assert.deepEqual(c.agent, { provider: 'claude', model: 'opus', thinking: 'high' });
});
