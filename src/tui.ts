import { Plugin } from "@opencode/plugin/tui";
import { existsSync } from "node:fs";
import path from "node:path";
import { getCliConfigPath, expandHome } from "./config/paths.js";
import { getAttentionState, readCliConfig } from "./config/reader.js";
import { updateCliConfig } from "./config/writer.js";

const PLUGIN_ID = "opencode-attention-control";

function pct(volume: number) {
  return Math.round(volume * 100);
}

function isAbsolutePath(p: string) {
  return path.isAbsolute(p) || /^[a-zA-Z]:[\\/]/.test(p);
}

function windowsMediaDir() {
  const root = process.env.SystemRoot || process.env.WINDIR || "C:/Windows";
  return path.join(root, "Media").replace(/\\/g, "/");
}

function windowsPresets() {
  if (process.platform !== "win32") return [] as { title: string; value: string; description: string }[];
  const media = windowsMediaDir();
  const candidates = [
    { title: "Windows notify.wav", file: `${media}/notify.wav`, description: "Classic notification" },
    { title: "Windows chimes.wav", file: `${media}/chimes.wav`, description: "Soft chimes" },
    { title: "Windows ding.wav", file: `${media}/ding.wav`, description: "Short ding" },
    { title: "Windows tada.wav", file: `${media}/tada.wav`, description: "Tada" },
  ];
  return candidates
    .filter((c) => existsSync(c.file))
    .map((c) => ({ title: c.title, value: c.file, description: c.description }));
}

function formatState(state: { sound: boolean | null; volume: number | null; doneSound: string | null }) {
  const sound = state.sound === null ? "not set (OpenCode default)" : state.sound ? "ON" : "OFF";
  const volume = state.volume === null ? "not set" : `${pct(state.volume)}%`;
  return `sound ${sound}, volume ${volume}, done: ${state.doneSound ?? "(default)"}`;
}

export default Plugin.define({
  id: PLUGIN_ID,
  setup(context) {
    const configPath = getCliConfigPath();

    const loadState = async () => {
      const res = await readCliConfig(configPath);
      if (!res.ok) {
        context.ui.toast.show({ title: "Sound settings", message: res.error, variant: "error" });
        return null;
      }
      return { ...getAttentionState(res.config), missing: res.missing, path: res.path };
    };

    const setSound = async (enabled: boolean) => {
      try {
        const r = await updateCliConfig(configPath, ["attention", "sound"], enabled);
        context.ui.toast.show({
          title: "Sound",
          message: enabled ? "Attention sound ON" : "Attention sound OFF",
          variant: enabled ? "success" : "warning",
        });
        return r.changed;
      } catch (err: any) {
        context.ui.toast.show({ title: "Sound", message: err?.message ?? String(err), variant: "error" });
        return false;
      }
    };

    const setVolume = async () => {
      const current = await loadState();
      if (!current) return;
      const input = await context.ui.dialog.prompt({
        title: "Sound volume (0-100)",
        placeholder: current.volume === null ? "e.g. 75" : String(pct(current.volume)),
      });
      if (input == null || input.trim() === "") return;
      const n = Number(input.trim().replace(/%\s*$/, ""));
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        context.ui.toast.show({ title: "Sound", message: "Enter a number from 0 to 100", variant: "error" });
        return;
      }
      const value = Math.round(n) / 100;
      try {
        await updateCliConfig(configPath, ["attention", "volume"], value);
        context.ui.toast.show({ title: "Sound", message: `Volume set to ${Math.round(value * 100)}%`, variant: "success" });
      } catch (err: any) {
        context.ui.toast.show({ title: "Sound", message: err?.message ?? String(err), variant: "error" });
      }
    };

    const setDoneSound = async () => {
      const current = await loadState();
      if (!current) return;

      const options = [
        { title: "Default (built-in)", value: "__default__", description: "Remove done override and use OpenCode default" },
        ...windowsPresets(),
        { title: "Custom path...", value: "__custom__", description: current.doneSound ? `Current: ${current.doneSound}` : "Enter a .wav path" },
      ];

      const choice = await context.ui.dialog.select({
        title: "Done sound (prompt finished)",
        options,
      });
      if (choice == null) return;

      let value: string | undefined;
      if (choice === "__default__") {
        value = undefined;
      } else if (choice === "__custom__") {
        const p = await context.ui.dialog.prompt({
          title: "Custom sound path (absolute .wav recommended)",
          placeholder: current.doneSound ?? (process.platform === "win32" ? `${windowsMediaDir()}/notify.wav` : "/path/to/done.wav"),
        });
        if (p == null || p.trim() === "") return;
        const expanded = expandHome(p.trim());
        if (!isAbsolutePath(expanded)) {
          context.ui.toast.show({ title: "Sound", message: "Please use an absolute path", variant: "error" });
          return;
        }
        const exists = existsSync(expanded);
        if (!exists) {
          const confirm = await context.ui.dialog.confirm({
            title: "File not found",
            message: `File does not exist:\n${expanded}\n\nSave this path anyway?`,
            label: { confirm: "Save anyway", cancel: "Cancel" },
          });
          if (!confirm) return;
        } else if (!expanded.toLowerCase().endsWith(".wav")) {
          context.ui.toast.show({ title: "Sound", message: "Warning: non-.wav file may not play on all platforms", variant: "warning" });
        }
        value = expanded;
      } else {
        value = String(choice);
      }

      try {
        await updateCliConfig(configPath, ["attention", "sounds", "done"], value);
        context.ui.toast.show({
          title: "Sound",
          message: value ? `Done sound set: ${value}` : "Done sound reset to default",
          variant: "success",
        });
      } catch (err: any) {
        context.ui.toast.show({ title: "Sound", message: err?.message ?? String(err), variant: "error" });
      }
    };

    const testDoneSound = async () => {
      const current = await loadState();
      if (!current) return;
      try {
        const r = await context.attention.notify({
          title: "Sound test",
          message: "Testing done sound",
          notification: false,
          sound: { name: "done", volume: current.volume ?? 1, when: "always" },
        });
        if (r.ok && r.sound) {
          context.ui.toast.show({ title: "Sound", message: "Test sound played", variant: "success" });
        } else if (r.skipped === "attention_disabled") {
          context.ui.toast.show({ title: "Sound", message: "Not played — attention is off. Turn sound ON first.", variant: "warning" });
        } else {
          context.ui.toast.show({ title: "Sound", message: `Not played (${r.skipped ?? "unknown"})`, variant: "warning" });
        }
      } catch (err: any) {
        context.ui.toast.show({ title: "Sound", message: `Could not play test: ${err?.message ?? String(err)}`, variant: "error" });
      }
    };

    const openPanel = async () => {
      for (;;) {
        const current = await loadState();
        if (!current) return;
        const choice = await context.ui.dialog.select({
          title: `Attention Sound (${formatState(current)})`,
          options: [
            { title: current.sound === true ? "Turn sound OFF" : "Turn sound ON", value: "toggle", description: "attention.sound" },
            { title: "Set volume", value: "volume", description: current.volume === null ? "Not set (OpenCode default)" : `Current: ${pct(current.volume)}% (stored 0..1)` },
            { title: "Set done sound", value: "done", description: current.doneSound ?? "(default)" },
            { title: "Test done sound", value: "test", description: "Play done sound via OpenCode attention" },
            { title: "Show config path", value: "path", description: configPath },
          ],
        });

        if (choice == null) return;
        if (choice === "toggle") await setSound(current.sound !== true);
        else if (choice === "volume") await setVolume();
        else if (choice === "done") await setDoneSound();
        else if (choice === "test") await testDoneSound();
        else if (choice === "path") await context.ui.dialog.alert({ title: "Config path", message: configPath });
      }
    };

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "attention_control.sound",
          title: "Attention sound settings",
          group: "Settings",
          palette: true,
          slash: { name: "sound", aliases: ["snd"] },
          run: () => openPanel(),
        },
      ],
    }));
  },
});
