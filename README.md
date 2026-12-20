# opencode-attention-control

Small **OpenCode v2 TUI plugin** to control OpenCode’s built-in **attention** sound settings from inside the TUI.

> **Important**
> - This is a **TUI-only plugin** for **OpenCode v2**.
> - It must be configured in **`cli.json`** under `"plugins"` (not `opencode.jsonc`).
> - It does **not** work on OpenCode v1 (`@opencode-ai/plugin` / old plugin API).

## What it is

`opencode-attention-control` is a native settings controller — **not** a sound engine.

It lets you quickly manage OpenCode’s built-in `attention` settings (the same settings OpenCode uses for prompt-finish/attention sounds) without manually editing config.

## Features

Open the panel with:
- Slash command: **`/sound`** (alias: `/snd`)
- Command palette (`Ctrl+P`): **Attention sound settings**

Actions (v0.1.0):
- Toggle `attention.sound` ON/OFF
- Set `attention.volume` (UI shows `0–100%`, stored as `0..1`)
- Set/reset `attention.sounds.done` (Default / Windows preset / custom absolute path)
- Test done sound (via OpenCode’s built-in attention system)

## Requirements

- **OpenCode v2** (TUI)
- OpenCode plugin runtime (Bun/Node environment provided by OpenCode)

## Install / Setup

### Option A — Local clone (recommended for now)

1. Clone this repo to a stable folder:

```bash
git clone https://github.com/A-THIF/opencode-attention-control.git
cd opencode-attention-control
bun install
```

2. Add the plugin path to your OpenCode CLI config (`~/.config/opencode/cli.json`):

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    "C:/path/to/opencode-attention-control"
  ]
}
```

3. Reload/restart OpenCode TUI.
4. Run `/sound`.

### Option B — Manual config (local folder path)

If you already have the folder locally, just add its absolute path to `cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    "C:/Users/you/path/to/opencode-attention-control"
  ]
}
```

### Option C — npm (after publish)

When published to npm, the intended install is:

```bash
opencode plugin add opencode-attention-control
```

Then verify the entry appears in `cli.json` (TUI-only plugins belong in `cli.json`).

## Where is the config file?

OpenCode v2 CLI config location:

- `~/.config/opencode/cli.json`
- or `$XDG_CONFIG_HOME/opencode/cli.json` (when set)

There is no project-local CLI settings file for this.

## `cli.json` vs `opencode.jsonc` (important)

This is the most common install mistake.

| Plugin type | Config file | Key |
|---|---|---|
| **This plugin (TUI-only)** | `cli.json` | `"plugins"` |
| Server plugins | `opencode.json` / `opencode.jsonc` | `"plugins"` (v2) |
| OpenCode v1 legacy TUI config | `tui.json` (legacy) | not used by v2 |

Use **`cli.json`** for this plugin.

## Usage

1. Open OpenCode TUI
2. Run `/sound` (or `Ctrl+P` → “Attention sound settings”)
3. Pick an action:
   - Turn sound ON/OFF
   - Set volume
   - Set done sound (Default / Windows preset / custom path)
   - Test done sound
4. The selected change is written immediately to `cli.json` (OpenCode reloads config live).

## Config keys managed

This plugin only touches these keys (when you choose an action):

- `attention.sound` (boolean)
- `attention.volume` (number `0..1`; UI shows `%`)
- `attention.sounds.done` (string path, or removed when set to Default)

Example:

```json
{
  "attention": {
    "sound": true,
    "volume": 0.5,
    "sounds": {
      "done": "C:/Windows/Media/notify.wav"
    }
  }
}
```

It does **not** modify unrelated settings.

## What it won’t do

- No custom sound playback engine (uses OpenCode’s built-in attention system)
- No event-hook notification system
- No writes during plugin setup (writes only on explicit user action)
- No automatic rewrite of unrelated config keys

## Behavior / safety notes

- **Live reload:** valid `cli.json` edits reload while the TUI is running (no restart usually needed).
- **JSONC-safe writes:** preserves comments/formatting where possible and preserves unrelated keys.
- **Atomic writes:** temp file + rename (with Windows retry/fallback).
- **BOM/line endings:** preserves UTF-8 BOM and newline style.
- **Missing config:** if `cli.json` is missing, it is created on first explicit save (with `$schema`).
- **Custom sound path:** soft validation. Missing/unreadable custom sound may fall back to OpenCode’s built-in sound — use “Test done sound”.
- **Windows presets:** shown only on Windows and only if the file exists.

## Troubleshooting

- **`/sound` doesn’t appear**
  - Make sure the plugin is in `cli.json` `"plugins"` (not `opencode.jsonc`).
  - Make sure you’re on OpenCode v2.
  - Reload/restart OpenCode.
- **No sound**
  - Check `attention.sound` is `true`.
  - Check `attention.volume`.
  - Check OS/terminal volume and mute state.
  - Use “Test done sound”.
- **Config parse error**
  - The plugin refuses to write when `cli.json` has syntax errors (to avoid corruption). Fix JSON/JSONC syntax first.
- **Backup recommendation**
  - Back up `cli.json` before first use (example: copy to `cli.json.bak`).

## Development

```bash
bun install
bun test
bun run typecheck
```

Local dev: point `cli.json` `"plugins"` to your local checkout path.

## Related projects

- [mohak34/opencode-notifier](https://github.com/mohak34/opencode-notifier) — event notifications/sounds
- [jimrubenstein/opencode-sfx](https://github.com/jimrubenstein/opencode-sfx) — sound effects/themes
- [Stephanvs/opencode-sfx](https://github.com/Stephanvs/opencode-sfx) — OpenCode event sound plugin

This project is different: it manages OpenCode’s **native attention config** instead of implementing its own sound/event engine.

## License

MIT — see [LICENSE](./LICENSE).  
Changelog: [CHANGELOG.md](./CHANGELOG.md).  
Issues: https://github.com/A-THIF/opencode-attention-control/issues
