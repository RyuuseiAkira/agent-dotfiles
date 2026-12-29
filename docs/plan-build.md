# Plan and Build in Paseo

Setup adds two agent profiles to Paseo and a `team` command that chooses their models. It works the same on Windows and NixOS.

1. Start a new chat, pick **Plan** and describe the task.
2. Start another new chat in the same workspace, pick **Build** and paste the plan.

Build starts one worker for each task that can run now, chooses a model for each, and has another model review the result. It fixes serious review problems and lists minor ones for you.

## Choose the models

| Command | Uses |
| --- | --- |
| `team` | Shows the current choice |
| `team no-claude` | GPT and Antigravity |
| `team no-agy` | GPT and Claude |
| `team no-gpt` | Claude and Antigravity |
| `team all` | Everything |

You can combine two. GPT or Claude must stay on, because one of them leads. Open chats keep their old models, so start a new one.

To change which model does which job, edit the two lists at the top of `shared/paseo/team.mjs`, then run `team` with your usual option. Setup and updates keep your last choice. They overwrite edits made to Plan or Build in Paseo's settings, but leave your other profiles alone.

If setup says Paseo's `config.json` does not exist, start Paseo once, then run `team all`.

## Before you use Build

Build and its workers edit files and run commands without asking. "Do not commit or push" is an instruction, not a lock. Commit your own work first, or start Build in a worktree.
