# Changelog

## Unreleased

- docs: added a real demo GIF of the `/sound` panel (open panel, toggle sound, set volume, pick done sound, test sound, show config path).
- README: Preview now shows the real recording; the SVG illustration is kept as a secondary static image.

## 0.1.2 — 2026-12-20

- Fix writer regressions/edge cases found in Claude cross-check:
  - insert new keys without reformatting unrelated config (no one-line array explosion, no trailing-comment move);
  - delete a key by property node (fixes missed deletes) and remove empty parent `sounds` object when it becomes empty;
  - preserve local line endings (no whole-file EOL normalisation);
  - no-op missing-key delete does not create `cli.json`.
- Windows presets resolve from `%SystemRoot%` (fallback `WINDIR`/`C:/Windows`).
- README: moved Quick Start up, clarified “illustration not screenshot”, tightened safety/formatting claims to match implementation, added Limitations/TOC anchors, documented npm-not-published status.
- Added tests for trailing-comment insert, one-line root insert, empty `sounds` cleanup, mixed-EOL preservation, and no-op-missing behavior.

## 0.1.1 — 2026-12-20

- Fix test-sound action reporting success when nothing played (now reports
  `attention_disabled` / skip reason from `context.attention.notify`).
- Show unset `attention.sound` / `attention.volume` as “not set (OpenCode
  default)” instead of guessing OFF / 100%.
- Strip a trailing `%` in volume input (e.g. `75%` now accepted).
- Resolve symlinked `cli.json` before writing (dotfile-manager setups keep
  working; the link is preserved).
- README accuracy fixes from an independent Claude cross-check: fixed broken
  TOC anchors, qualified formatting-preservation claims, corrected sidebar /
  Esc / test-sound wording, added Purpose + Limitations + tested-version notes.
- Removed UTF-8 BOMs from repo files; added LICENSE holder name.
- Added reader/writer tests (comments, CRLF, BOM, missing file, parse errors,
  non-object `attention`, no-op writes).

## 0.1.0 — 2026-12-20

- Initial release.
- `/sound` TUI command/dialog to control OpenCode built-in attention settings.
- Toggle `attention.sound`, set `attention.volume`, set/reset `attention.sounds.done`.
- Safe JSONC config updates with atomic write.
