# Set up on NixOS

The flake includes a GitHub Actions build. A full sign-in and service test on a real NixOS machine is not yet verified. These modules target x86-64 NixOS with Home Manager. On other x86-64 Linux distributions, `bash linux/setup.sh --tools-only` installs the four independently distributed tools; you must provide OMP, CodeGraph, QMD, ast-grep, Node 22.13+, uv, and your own services.

1. Add this input to the system flake. Use an SSH key with access to the private repository:

   ```nix
   inputs.agent-dotfiles.url = "git+ssh://git@github.com/RyuuseiAkira/agent-dotfiles";
   ```

   Include `inputs.agent-dotfiles.nixosModules.default` in `nixosSystem.modules` and `inputs.agent-dotfiles.homeManagerModules.default` in the Home Manager user's `imports`. For example, where `inputs` denotes your flake inputs:

   ```nix
   modules = [
     inputs.agent-dotfiles.nixosModules.default
     inputs.home-manager.nixosModules.home-manager
     {
       home-manager.users.YOUR_USER.imports = [
         inputs.agent-dotfiles.homeManagerModules.default
       ];
     }
   ];
   ```

   Add these to your existing module list rather than replacing it. Do not import Home Manager twice.

2. Run `nh os switch` in your system flake directory, then open a new terminal. `omp --version`, `node --version`, and `qmd --version` should work. If you use standalone Home Manager, add the Home Manager module to its own configuration and activate it as well.
3. In a separate terminal, clone and run setup:

   ```bash
   git clone git@github.com:RyuuseiAkira/agent-dotfiles.git
   cd agent-dotfiles
   bash linux/setup.sh
   ```

   The script verifies the EasyCLIProxyAPI and CASS release archives, starts both user services, and prompts for the client key. Press Enter to finish sign-in later.
4. Run `journalctl --user -u ecpa-web -n 80` and find the initial Web UI password. Do not share the log. Open `http://127.0.0.1:9317`, log in, sign in to your provider accounts, and start the model proxy on `127.0.0.1:8317`. Keep LAN access off. The Web UI password and the `sk-` client key are different.
5. In **API Keys**, replace any public default key with a generated `sk-` key and save it. Run `bash linux/setup.sh` again and paste this **client key** at the hidden prompt. All six checks should show `OK`. In a fresh Paseo chat choose `ecpa/gpt-6.2-sol` explicitly.

## Paseo, Plan and Build

The Home Manager module installs Paseo (the command and the desktop app) and the Antigravity CLI. `antigravity-cli` is unfree, so your system needs `nixpkgs.config.allowUnfree = true`.

1. Run `agy` once and sign in.
2. Start Paseo once, so that it creates `~/.paseo/config.json`.
3. With Paseo still running, run `bash linux/setup.sh` again. On the first run it adds Plan and Build, the Paseo settings and the Progress and Better Paseo plugins. Settings you already have are kept.
4. Paseo asks once whether to allow each plugin.

Use `team` to change models. See [Plan and Build](plan-build.md).

If you run Paseo with the `services.paseo` NixOS module, leave its `settings` option unset. When it is set, NixOS rewrites `config.json` each time the service starts and removes the profiles.

## What setup does not copy

- **Accounts and keys.** Sign in to Codex and Claude again in EasyCLIProxyAPI, and create a new client key. Do not copy the OAuth files: two machines refreshing the same login can sign each other out.
- **Your own skills.** Setup installs the superpowers skills. Copy anything else in `~/.agents/skills` yourself, for example with `scp -r`.
- **Chats, indexes and Windows-only settings.** Index each project again with [the project guide](project-setup.md).

## Remote machine

For a remote NixOS machine use `ssh -L 9317:127.0.0.1:9317 user@host`; open the same local URL. Do not bind either service to all interfaces.
