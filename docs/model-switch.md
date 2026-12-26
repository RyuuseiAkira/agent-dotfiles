# Switch between a plan model and a build model

A small Paseo plugin. In an open OMP chat, **Alt+M** switches between:

| | Model | Thinking |
| --- | --- | --- |
| Plan | `ecpa/claude-opus-5-6` | High |
| Build | `ecpa/gpt-6.2-sol` | Medium |

The list button in the message box does the same. Use the button in a chat you have not started yet, because plugin shortcuts only work in open chats. From any other OMP model, the first switch goes to the plan model. Chats with other providers are left alone.

It changes the model only. The agent can still edit files, so ask it to plan, or start the message with `/plan`.

## Install

From the clone, with Paseo running:

```text
paseo plugin install /full/path/to/agent-dotfiles/shared/paseo/model-switch
```

On Windows, if `paseo` is not found, use `resources\bin\paseo.cmd` in Paseo's install folder. Paseo then asks once whether to allow the plugin. Paseo runs the plugin from this folder, so keep the clone where it is.

## Change it

- **Models:** edit the first lines of `shared/paseo/model-switch/client/switch.ts`, then run `paseo plugin reload model-switch`.
- **Key:** Paseo **Settings → Shortcuts**.
- **Remove:** `paseo plugin remove model-switch`.

Each switch makes the new model read the whole chat again, which uses extra quota. Switch once per task, not every message.
