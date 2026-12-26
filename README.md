<div align="center">

# 🔊 opencode-attention-control

**Control OpenCode’s built-in attention sounds — without editing config by hand.**

Toggle sound · Set volume · Pick the “prompt finished” sound · Test it instantly

**For OpenCode v2 TUI users who want to toggle, quiet, or replace the built-in
finish sound — without hand-editing `cli.json`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![OpenCode](https://img.shields.io/badge/OpenCode-v2%20%7C%20TUI%20only-blue)](https://opencode.ai/docs/build/plugins/cli)
[![Version](https://img.shields.io/badge/version-0.1.2-green)](./CHANGELOG.md)
![Platform](https://img.shields.io/badge/platform-Windows%20tested-lightgrey)

</div>

> [!IMPORTANT]
> **TUI-only plugin for OpenCode v2.** Configure it in **`cli.json`** under `"plugins"` — **not** `opencode.jsonc`.
> It does not work on OpenCode v1 (old `@opencode-ai/plugin` API).

---

## 📖 Contents

- [Purpose](#-purpose)
- [Preview](#preview)
- [Quick start (30 seconds)](#-quick-start-30-seconds)
- [At a glance](#-at-a-glance)
- [How you open it](#how-you-open-it)
- [UI walkthrough](#ui-walkthrough)
- [How it works](#-how-it-works)
- [Install / setup](#install-setup)
- [What it writes to your config](#what-it-writes-to-your-config)
- [cli.json vs opencode.jsonc](#clijson-vs-opencodejsonc-dont-mix-these-up)
- [Safety by design](#safety-by-design)
- [Limitations](#limitations-v01x)
- [This plugin vs sound-effect plugins](#-this-plugin-vs-sound-effect-plugins)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)

---

## 🎯 Purpose

**Why this repo exists:** OpenCode v2 can play an attention sound when a prompt
finishes (and on permission/question/error events), but those sounds are only
configured through `attention.*` keys in `~/.config/opencode/cli.json`
— leaving you to remember that volume is stored as `0..1`, find valid absolute
`.wav` paths, and avoid breaking your JSONC in the process.

This plugin removes that friction with one in-TUI panel (`/sound`):

| Without this plugin | With this plugin |
|---|---|
| Open `cli.json` in an editor to toggle a sound | Type `/sound` → toggle, done |
| Guess `0..1` values (`0.5` = 50%?) | Type `75` → stored safely as `0.75` |
| Hunt for a `.wav` path & paste it correctly | Pick a preset, or paste a path (absolute required; missing file asks first, non-`.wav` only warns) |
| Risk corrupting JSONC/comments | Insert-only, JSONC-aware edits: only the target key is added/updated/removed; other values/comments stay in place; atomic writes |
| No way to hear the change immediately | **Test done sound** plays it via OpenCode itself |

**Who it’s for:** OpenCode v2 TUI users who want the built-in “prompt finished”
(and attention) sounds on/off, quieter/louder, or replaced — without leaving the TUI.

**Who it’s not for:** users wanting custom sound packs, event hooks, or their own
notification engine. For those, see the sound-effect plugins linked under
[This plugin vs sound-effect plugins](#-this-plugin-vs-sound-effect-plugins).
This plugin deliberately stays a small *settings controller*: OpenCode still
plays every sound.

> Honest scope note: v0.1 ships a dialog (`/sound`) only. A sidebar status
> widget is a possible later addition — this release does not add clickable
> controls to OpenCode’s built-in sidebar.

---

## Preview

![Attention Sound panel: /sound, turn sound ON, set volume, pick done sound, test sound, show config path](https://raw.githubusercontent.com/A-THIF/opencode-attention-control/main/docs/opencode-attention-control-demo.gif)

*Real screen recording (GIF, ~14 s) of the actual `/sound` panel in OpenCode v2.5.1 on Windows:
open `/sound`, toggle sound, set volume, pick the done sound, test it, show config path.*

*Static illustration of the same panel: [`docs/ui-sound-panel.svg`](./docs/ui-sound-panel.svg)*

---

## 🚀 Quick start (30 seconds)

```text
1. Clone      git clone https://github.com/A-THIF/opencode-attention-control.git
2. Setup      cd opencode-attention-control && bun install
3. Connect    bun run plugin:install        (no JSON editing)
4. Use        restart/reload OpenCode, then type /sound
5. Remove     bun run plugin:uninstall      (one command)
```

---

## ⚡ At a glance

| | |
|---|---|
| **Open with** | `/sound` or `Ctrl+P` → *Attention sound settings* |
| **You can** | Turn sound ON/OFF · Set volume `0–100%` · Set/reset the done sound · Test the sound |
| **It edits** | Only `attention.sound`, `attention.volume`, `attention.sounds.done` in `cli.json` |
| **It does not** | Play its own sounds, hook events, or invent a notification engine |
| **Needs** | OpenCode v2 (TUI) |

---

## How you open it

Two ways in — same panel:

```text
┌─ Way 1: slash command (fastest) ─────────────┐
│  ❯ /sound↵                                    │
│    alias: /snd                                │
└───────────────────────────────────────────────┘

┌─ Way 2: command palette ──────────────────────┐
│  Ctrl+P (default) → "Attention sound settings"│
│           →  ↵                                │
└───────────────────────────────────────────────┘
```

### Keyboard controls

| Key | Action |
|---|---|
| `↑` / `↓` | Move between options |
| `↵` Enter | Select / confirm |
| `Esc` | Close main panel; in a sub-dialog, go back to the main panel (nothing saved until you confirm an action) |
| `Ctrl+P` | Open command palette |

---

## UI walkthrough

### 1 — Main panel (opens first)

The title always shows your **current state**, so you never guess what’s set:

```text
┌────────────────────────────────────────────────────────────────┐
│ Attention Sound (sound ON, volume 50%, done: …/notify.wav)     │
│ ────────────────────────────────────────────────────────────── │
│ ❯ Turn sound OFF                    attention.sound            │
│   Set volume                        Current: 50% (stored 0..1) │
│   Set done sound                    C:/Windows/Media/notify.wav│
│   Test done sound                   Play via OpenCode attention│
│   Show config path                  C:\Users\you\.config\…    │
│                                                                │
│ ↑↓ navigate    ↵ select    esc close                           │
└────────────────────────────────────────────────────────────────┘
```

> The first row flips automatically: `Turn sound OFF` when sound is ON, `Turn sound ON` when it’s OFF.

### 2 — Set volume

```text
┌──────────────────────────────────┐
│ Sound volume (0-100)             │
│ ❯ 75_                            │   ← type 0–100, Enter to save
│                                  │
│  UI shows %  →  stored as 0..1   │
│  75%         →  0.75             │
└──────────────────────────────────┘
        │
        ▼  toast confirms
┌──────────────────────────────────┐
│ ✓ Sound — Volume set to 75%      │
└──────────────────────────────────┘
```

### 3 — Set the “done” (prompt-finished) sound

```text
┌────────────────────────────────────────────────────────────────┐
│ Done sound (prompt finished)                                   │
│ ❯ Default (built-in)    Remove override, use OpenCode default  │
│   Windows notify.wav    Classic notification                   │
│   Windows chimes.wav    Soft chimes                            │
│   Windows ding.wav      Short ding                             │
│   Windows tada.wav      Tada                                   │
│   Custom path...        Enter an absolute .wav path            │
└────────────────────────────────────────────────────────────────┘
```

- **Default** removes the `done` override entirely.
- **Windows presets** appear only on Windows, and only if the file exists (resolved from `%SystemRoot%`).
- **Custom path…** asks for an absolute path (`~` is expanded). If the file isn’t found, it asks before saving.

### 4 — Test it

`Test done sound` plays the done sound through OpenCode’s own attention system at your current volume with `when: "always"` — a close preview (it bypasses focus-gating, so it may play even when a real attention sound would be suppressed while you’re watching the terminal). If attention is off, it now tells you instead of claiming success. Handy after changing a custom path.

---

## 🔄 How it works

```mermaid
flowchart LR
    A["You run /sound"] --> B["Panel reads<br/>cli.json (fresh each open)"]
    B --> C["You pick an action"]
    C --> D{"Action"}
    D --> E["Toggle sound"]
    D --> F["Enter volume 0–100"]
    D --> G["Pick done sound"]
    D --> H["Test sound"]
    E --> I["Safely update ONE key<br/>attention.* in cli.json"]
    F --> I
    G --> I
    H --> J["OpenCode plays<br/>built-in done sound"]
    I --> K["Toast ✓<br/>OpenCode reloads live"]
    K --> B
```

**Key idea:** this plugin is a *settings controller*. OpenCode stays in charge of playing sounds.

---

<a id="install-setup"></a>

## 📦 Install / setup (no manual JSON editing)

### 1) Clone + install deps

```bash
git clone https://github.com/A-THIF/opencode-attention-control.git
cd opencode-attention-control
bun install
```

> Use a permanent folder (not Downloads/temp) — OpenCode loads the plugin from this path.

### 2) Connect it to OpenCode (one command)

```bash
bun run plugin:install
```

This safely adds this repo to `~/.config/opencode/cli.json` → `"plugins"` (JSONC-safe, no manual editing).

Check status anytime:

```bash
bun run plugin:status
```

### 3) Reload and test

Restart/reload the OpenCode TUI, then run:

```text
/sound
```

You should see the **Attention Sound** panel.

### Uninstall (one command)

```bash
bun run plugin:uninstall
```

This removes only this plugin entry from `cli.json` (your other plugins/settings stay). Restart/reload OpenCode after.

<details>
<summary>Manual fallback (advanced) — edit <code>cli.json</code> yourself</summary>

Add/remove the folder path in `~/.config/opencode/cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    "C:/path/to/opencode-attention-control"
  ]
}
```

Config location:

```text
Windows        C:\Users\<you>\.config\opencode\cli.json
macOS / Linux  ~/.config/opencode/cli.json
Custom (XDG)   $XDG_CONFIG_HOME/opencode/cli.json
```

</details>

### npm (after publish)

```bash
opencode plugin add opencode-attention-control
```

Then confirm the entry landed in `cli.json` (TUI-only plugins belong there — see next section).

---

## What it writes to your config

Only the key you change is added, updated, or removed. Other values and comments
are left in place (no whole-file reformat / no line-ending normalisation):

```diff
  {
    "$schema": "https://opencode.ai/v2/cli.json",
    "attention": {
-     "sound": true,
+     "sound": false,                       ← toggle
-     "volume": 0.5,
+     "volume": 0.75,                        ← 75% in the UI
      "sounds": {
-       "done": "C:/Windows/Media/notify.wav"
+       "done": "C:/Users/you/sounds/done.wav"   ← custom path
      }
    }
  }
```

| UI action | Config key | Stored value |
|---|---|---|
| Turn sound ON/OFF | `attention.sound` | `true` / `false` |
| Set volume | `attention.volume` | `0.75` for 75% (range `0..1`) |
| Set done sound | `attention.sounds.done` | absolute `.wav` path |
| Done sound → Default | `attention.sounds.done` | key removed (built-in default) |

---

## `cli.json` vs `opencode.jsonc` (don’t mix these up)

This is the #1 install mistake:

| Plugin type | Config file | Key |
|---|---|---|
| **This plugin (TUI-only)** | **`cli.json`** | `"plugins"` |
| Server plugins | `opencode.json` / `opencode.jsonc` | `"plugins"` (v2) |
| OpenCode v1 legacy | `tui.json` (legacy) | not read by v2 |

👉 **Put this plugin in `cli.json`.** If `/sound` doesn’t appear, check here first.

---

## Safety by design

- ✅ **No writes on load** — config changes only when *you* pick an action; `Esc` on the main panel changes nothing.
- ✅ **Fresh read every time** — the panel re-reads `cli.json` on open and again before saving.
- ✅ **One key at a time (insert-only)** — only the target key is added/updated/removed; other values and comments are left in place. No whole-file reformat and no line-ending normalisation.
- ✅ **Atomic writes** — temp file + rename (with Windows retry/fallback), permissions preserved; symlinked `cli.json` is resolved and written through, so the link survives.
- ✅ **BOM / line endings preserved** — UTF-8 BOM and existing line-ending style are kept.
- ✅ **No-op = no write** — if nothing changes (including a missing key delete), the file is not created/touched.
- ✅ **Refuses bad writes** — if `cli.json` has a syntax error, it shows an error instead of overwriting.
- ✅ **Live reload** — valid edits apply while the TUI is running; no restart usually needed.

### Limitations (v0.1.x)

- Only the **done** sound is editable; other `attention.sounds.*` events,
  `sounds_pack`/`sound_pack`, and the `notifications` toggle are not yet in the panel.
- No clickable OpenCode sidebar widget in v0.1.x (dialog only, via `/sound` / command palette).
- Windows presets are Windows-only and appear only if the file exists (from `%SystemRoot%\Media`).
- Unset keys are shown as **“not set (OpenCode default)”** — this plugin does not guess OpenCode’s defaults.
- Tested on **Windows with OpenCode v2.5.1** (2026-12-20, config smoke-tested).
  macOS/Linux follow the same `~/.config` / `XDG_CONFIG_HOME` rules in code but
  are not yet verified on those OSes.
- Not yet published to npm — `opencode plugin add opencode-attention-control`
  is the planned install once published; use the local-clone install until then.
- `docs/opencode-attention-control-demo.gif` is a real screen recording (Windows, OpenCode v2.5.1); `docs/ui-sound-panel.svg` is a static illustration of the same panel.

---

## 🔀 This plugin vs sound-effect plugins

| | **opencode-attention-control** (this) | Event sound plugins* |
|---|---|---|
| Plays its own sounds? | ❌ No | ✅ Yes, on events |
| Controls | OpenCode’s **built-in** `attention.*` settings | Its own sound files/themes |
| Runs as | TUI-only plugin (`cli.json`) | Server/event or multi-client hooks |
| Best for | “Just let me toggle/volume/pick the finish sound” | Custom sound packs & event sounds |

\* e.g. [opencode-notifier](https://github.com/mohak34/opencode-notifier), [opencode-sfx (jimrubenstein)](https://github.com/jimrubenstein/opencode-sfx), [opencode-sfx (Stephanvs)](https://github.com/Stephanvs/opencode-sfx)

---

## 🔧 Troubleshooting

| Symptom | Likely cause → fix |
|---|---|
| `/sound` doesn’t appear | Plugin added to `opencode.jsonc` instead of `cli.json` → move it. Also confirm OpenCode **v2**, then reload/restart. |
| Panel opens but no sound on test | `attention.sound` is OFF, volume is `0`, or OS/terminal is muted → check all three, then *Test done sound*. |
| Custom sound doesn’t play | Missing/unreadable override falls back to the built-in sound (and non-`.wav` may not play at all on some platforms) → use *Test done sound* to verify, check the absolute path. |
| “Invalid JSON/JSONC” error | `cli.json` has a syntax error → fix the file; the plugin refuses to overwrite broken config. |
| Windows presets missing | Normal on macOS/Linux, or the `C:\Windows\Media\*.wav` file doesn’t exist → use Default or Custom path. |

---

## 🧑‍💻 Development

```bash
bun install
bun test
bun run typecheck
```

Project layout:

```text
opencode-attention-control/
├── src/
│   ├── tui.ts            ← /sound panel + commands
│   └── config/
│       ├── paths.ts      ← finds cli.json (XDG / ~/.config, cross-platform)
│       ├── reader.ts     ← safe JSONC read + current state
│       └── writer.ts     ← one-key atomic update, comments preserved
├── tests/
├── docs/
│   ├── opencode-attention-control-demo.gif  ← real /sound panel recording
│   └── ui-sound-panel.svg                   ← static illustration
├── package.json          ← exports ./tui → ./src/tui.ts
└── README.md
```

Local dev loop: point `cli.json` `"plugins"` at your checkout path, then reload OpenCode.

---

<div align="center">

**MIT** · [CHANGELOG](./CHANGELOG.md) · [Issues](https://github.com/A-THIF/opencode-attention-control/issues)

Made to make OpenCode’s built-in attention sounds easy to control.

</div>
