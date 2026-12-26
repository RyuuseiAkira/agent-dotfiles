import type { PluginComposer } from '@getpaseo/plugin/client';

// Change your preferred models here, then run: paseo plugin reload model-switch
export const PLAN = { model: 'ecpa/claude-opus-5-6', thinking: 'high' };
export const BUILD = { model: 'ecpa/gpt-6.2-sol', thinking: 'medium' };

type Composer = Pick<PluginComposer, 'agent' | 'setModel' | 'setThinking'>;

export async function switchModel(composer: Composer) {
  if (composer.agent.provider !== 'omp') return;
  const next = composer.agent.model === PLAN.model ? BUILD : PLAN;
  await composer.setModel(next.model);
  await composer.setThinking(next.thinking);
}
