import { type PluginClientContext, useComposer } from '@getpaseo/plugin/client';
import { Toggle } from '@getpaseo/plugin/client/ui';
import { PLAN, switchModel } from './client/switch';

// Shortcuts cannot reach a chat that has not started yet; this button can.
function PlanModelToggle() {
  const composer = useComposer();
  if (composer.agent.provider !== 'omp') return null;
  return (
    <Toggle
      title="Plan model"
      icon="ListTodo"
      value={composer.agent.model === PLAN.model}
      onValueChange={() => switchModel(composer)}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addAction({
    id: 'switch',
    title: 'Switch plan/build model',
    icon: 'ListTodo',
    context: 'agent',
    async run({ agent, composers }) {
      for (const composer of composers({ agentId: agent.id })) await switchModel(composer);
    },
  });
  client.addKeybinding({ action: 'switch', combo: 'Alt+M' });
  client.addCommandCenterItem({ id: 'switch', action: 'switch', keywords: ['plan', 'build', 'model'] });
  client.addComposerItem({ id: 'plan-model', Component: PlanModelToggle });
  return () => {};
}
