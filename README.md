<div align="center">

# 🔊 opencode-attention-control

**Control OpenCode’s built-in attention sounds — without editing config by hand.**

Toggle sound · Set volume · Pick the “prompt finished” sound · Test it instantly

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![OpenCode](https://img.shields.io/badge/OpenCode-v2%20%7C%20TUI%20only-blue)](https://opencode.ai/docs/build/plugins/cli)
[![Version](https://img.shields.io/badge/version-0.1.0-green)](./CHANGELOG.md)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)

</div>

> [!IMPORTANT]
> **TUI-only plugin for OpenCode v2.** Configure it in **`cli.json`** under `"plugins"` — **not** `opencode.jsonc`.
> It does not work on OpenCode v1 (old `@opencode-ai/plugin` API).

---

## 📖 Contents

- [Purpose](#-purpose)
- [Preview](#-preview)
- [How you open it](#-how-you-open-it)
- [UI walkthrough](#-ui-walkthrough)
- [How it works](#-how-it-works)
- [Quick start (30 seconds)](#-quick-start-30-seconds)
- [Install / setup](#-install--setup)
- [What it writes to your config](#-what-it-writes-to-your-config)
- [cli.json vs opencode.jsonc](#-clijson-vs-opencodejsonc-dont-mix-these-up)
- [Safety by design](#-safety-by-design)
- [This plugin vs sound-effect plugins](#-this-plugin-vs-sound-effect-plugins)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)

---

## 🎯 Purpose

**Why this repo exists:** OpenCode v2 can play an attention sound when a prompt
finishes (and on permission/question/error events), but those sounds are only
configurable by hand-editing `attention.*` keys in `~/.config/opencode/cli.json`
— remembering that volume is stored as `0..1`, finding valid absolute `.wav`
paths, and not breaking your JSONC in the process.

This plugin removes that friction with one in-TUI panel (`/sound`):

| Without this plugin | With this plugin |
|---|---|
| Open `cli.json` in an editor to toggle a sound | Type `/sound` → toggle, done |
| Guess `0..1` values (`0.5` = 50%?) | Type `75` → stored safely as `0.75` |
| Hunt for a `.wav` path & paste it correctly | Pick a preset, or paste a path with existence/extension checks |
| Risk corrupting JSONC/comments | One-key, comment-preserving, atomic writes |
| No way to hear the change immediately | **Test done sound** plays it via OpenCode itself |

**Who it’s for:** OpenCode v2 TUI users who want the built-in “prompt finished”
(and attention) sounds on/off, quieter/louder, or replaced — without leaving the TUI.

**Who it’s not for:** users wanting custom sound packs, event hooks, or their own
notification engine. For those, see the sound-effect plugins linked under
[This plugin vs sound-effect plugins](#-this-plugin-vs-sound-effect-plugins).
This plugin deliberately stays a small *settings controller*: OpenCode still
plays every sound.

> Honest scope note: controls live in the `/sound` dialog (command palette /
> slash command), not as clickable widgets inside OpenCode’s built-in sidebar —
> that panel isn’t extensible that way (see Usage for the exact UI).

---

## 🖥️ Preview

![Attention Sound panel opened with /sound in the OpenCode TUI](./docs/ui-sound-panel.svg)

*Illustrated recreation of the real panel. Titles, options and descriptions match `src/tui.ts`.*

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

## ⌨️ How you open it

Two ways in — same panel:

```text
┌─ Way 1: slash command (fastest) ─────────────┐
│  ❯ /sound↵                                    │
│    alias: /snd                                │
└───────────────────────────────────────────────┘

┌─ Way 2: command palette ──────────────────────┐
│  Ctrl+P  →  type "Attention sound settings"   │
│           →  ↵                                │
└───────────────────────────────────────────────┘
```

### Keyboard controls

| Key | Action |
|---|---|
| `↑` / `↓` | Move between options |
| `↵` Enter | Select / confirm |
| `Esc` | Close panel (no change is made) |
| `Ctrl+P` | Open command palette |

---

## 🎛️ UI walkthrough

### 1 — Main panel (opens first)

The title always shows your **current state**, so you never guess what’s set:

```text
┌────────────────────────────────────────────────────────────────┐
│ Attention Sound                                                │
│ sound ON, volume 50%, done: C:/Windows/Media/notify.wav        │
│ ────────────────────────────────────────────────────────────── │
│ ❯ Turn sound OFF                    attention.sound            │
│   Set volume                        Current: 50% (stored 0..1) │
│   Set done sound                    C:/Windows/Media/notify.wav│
│   Test done sound                   Play via OpenCode attention│
│   Show config path                  ~/.config/opencode/cli.json│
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
- **Windows presets** appear only on Windows, and only if the file exists.
- **Custom path…** asks for an absolute path (`~` is expanded). If the file isn’t found, it asks before saving.

### 4 — Test it

`Test done sound` plays the done sound through OpenCode’s own attention system at your current volume — so what you hear is exactly what OpenCode will play later. Handy after changing a custom path.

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

## 🚀 Quick start (30 seconds)

```text
1. Clone        git clone https://github.com/A-THIF/opencode-attention-control.git
2. Install deps bun install
3. Register     add the folder path to ~/.config/opencode/cli.json   →  see Install below
4. Use          restart/reload OpenCode, then type  /sound
```

---

## 📦 Install / setup

### Step 1 — Clone to a stable folder

```bash
git clone https://github.com/A-THIF/opencode-attention-control.git
cd opencode-attention-control
bun install
```

> Use a permanent path (not Downloads/temp) — `cli.json` will point at this folder.

### Step 2 — Register it in `cli.json`

Open `~/.config/opencode/cli.json` and add the folder path to `"plugins"`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    "C:/path/to/opencode-attention-control"
  ]
}
```

<details>
<summary>📍 Where is <code>cli.json</code> on my OS?</summary>

```text
Windows        C:\Users\<you>\.config\opencode\cli.json
macOS / Linux  ~/.config/opencode/cli.json
Custom (XDG)   $XDG_CONFIG_HOME/opencode/cli.json   ← if XDG_CONFIG_HOME is set
```

There is no project-local CLI settings file for this plugin.

💡 **Before first use:** back up the file (e.g. copy it to `cli.json.bak`).

</details>

### Step 3 — Reload and open the panel

Reload/restart the OpenCode TUI, then run `/sound`.

### Alternative — npm (after publish)

```bash
opencode plugin add opencode-attention-control
```

Then confirm the entry landed in `cli.json` (TUI-only plugins belong there — see next section).

---

## ⚙️ What it writes to your config

Only the key you changed — everything else is left alone:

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

## 🗂️ `cli.json` vs `opencode.jsonc` (don’t mix these up)

This is the #1 install mistake:

| Plugin type | Config file | Key |
|---|---|---|
| **This plugin (TUI-only)** | **`cli.json`** | `"plugins"` |
| Server plugins | `opencode.json` / `opencode.jsonc` | `"plugins"` (v2) |
| OpenCode v1 legacy | `tui.json` (legacy) | not read by v2 |

👉 **Put this plugin in `cli.json`.** If `/sound` doesn’t appear, check here first.

---

## 🛡️ Safety by design

- ✅ **No writes on load** — config changes only when *you* pick an action; `Esc` changes nothing.
- ✅ **Fresh read every time** — the panel re-reads `cli.json` on open and again before saving.
- ✅ **One key at a time** — unrelated settings, comments and formatting are preserved (JSONC-aware edits).
- ✅ **Atomic writes** — temp file + rename (with Windows retry/fallback), permissions preserved.
- ✅ **BOM / line endings** — UTF-8 BOM and CRLF/LF style are preserved.
- ✅ **Refuses bad writes** — if `cli.json` has a syntax error, it shows an error instead of overwriting.
- ✅ **Live reload** — valid edits apply while the TUI is running; no restart usually needed.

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
| Custom sound doesn’t play | Missing/unreadable/non-`.wav` file silently falls back to the built-in sound → use *Test done sound* to verify, check the absolute path. |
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
├── docs/ui-sound-panel.svg
├── package.json          ← exports ./tui → ./src/tui.ts
└── README.md
```

Local dev loop: point `cli.json` `"plugins"` at your checkout path, then reload OpenCode.

---

<div align="center">

**MIT** · [CHANGELOG](./CHANGELOG.md) · [Issues](https://github.com/A-THIF/opencode-attention-control/issues)

Made to make OpenCode’s built-in attention sounds easy to control.

</div>
