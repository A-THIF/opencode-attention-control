import { readFile, writeFile, rename, mkdir, stat, chmod, unlink, realpath } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { applyEdits, modify, parse, printParseErrorCode, type ParseError } from "jsonc-parser";
import { getCliConfigPath } from "../src/config/paths.js";

const SCHEMA = "https://opencode.ai/v2/cli.json";

function usage(): never {
  console.log(`Usage:
  bun run plugin:status
  bun run plugin:install    [--path <plugin-path>]
  bun run plugin:uninstall  [--path <plugin-path>]

Default path: this repo folder (${path.resolve(import.meta.dir, "..")})
Config file: ${getCliConfigPath()}`);
  process.exit(2);
}

function argValue(name: string) {
  const i = process.argv.indexOf(name);
  if (i >= 0) return process.argv[i + 1];
  return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripBom(text: string) {
  const hasBom = text.charCodeAt(0) === 0xfeff;
  return { bom: hasBom ? "\uFEFF" : "", text: hasBom ? text.slice(1) : text };
}
function detectNewline(text: string): "\n" | "\r\n" {
  return text.includes("\r\n") ? "\r\n" : "\n";
}
function detectIndent(text: string) {
  const match = text.match(/^[ \t]+(?=")/m);
  if (match?.[0]?.includes("\t")) return { insertSpaces: false, tabSize: 1, eol: detectNewline(text) as "\n" | "\r\n" };
  const size = match?.[0]?.length && match[0].length > 0 ? match[0].length : 2;
  return { insertSpaces: true, tabSize: size, eol: detectNewline(text) as "\n" | "\r\n" };
}

async function readRawConfig(configPath: string): Promise<{ raw: string; missing: boolean }> {
  try {
    return { raw: await readFile(configPath, "utf8"), missing: false };
  } catch (err: any) {
    if (err?.code === "ENOENT") return { raw: "", missing: true };
    throw err;
  }
}

function parseOrThrow(raw: string): Record<string, unknown> {
  const errors: ParseError[] = [];
  const parsed = parse(raw, errors, { allowTrailingComma: true });
  if (errors.length > 0) {
    const detail = errors.slice(0, 3).map((e) => `${printParseErrorCode(e.error)}@${e.offset}`).join(", ");
    throw new Error(`Invalid JSON/JSONC (${detail})`);
  }
  if (!isObject(parsed)) throw new Error("Config root must be a JSON object");
  return parsed;
}

async function atomicWrite(target: string, content: string) {
  let realTarget = target;
  try { realTarget = await realpath(target); } catch { /* new file */ }
  const dir = path.dirname(realTarget);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.tmp-${process.pid}-${randomBytes(4).toString("hex")}.attention-control`);
  let mode: number | undefined;
  try { mode = (await stat(realTarget)).mode & 0o777; } catch { /* new */ }
  await writeFile(tmp, content, { encoding: "utf8", mode });
  if (mode !== undefined) { try { await chmod(tmp, mode); } catch {} }
  try {
    await rename(tmp, realTarget);
  } catch (err) {
    try { await writeFile(realTarget, content, { encoding: "utf8", mode }); await unlink(tmp); }
    catch { try { await unlink(tmp); } catch {} throw err; }
  }
}

function normalizePluginPath(p: string) {
  // store as forward slashes for cross-platform config readability
  return path.resolve(p).replace(/\\/g, "/");
}

function samePath(a: unknown, b: string) {
  if (typeof a !== "string") return false;
  const na = path.resolve(a).replace(/\\/g, "/").toLowerCase();
  const nb = path.resolve(b).replace(/\\/g, "/").toLowerCase();
  return na === nb;
}

async function main() {
  const cmd = process.argv[2];
  if (!cmd || ["-h", "--help", "help"].includes(cmd)) usage();
  if (!["install", "uninstall", "status"].includes(cmd)) usage();

  const configPath = getCliConfigPath();
  const pluginPath = normalizePluginPath(argValue("--path") ?? path.resolve(import.meta.dir, ".."));
  const { raw, missing } = await readRawConfig(configPath);
  const { bom, text } = stripBom(raw);
  const base = text.trim().length > 0 ? text : `{\n  "$schema": "${SCHEMA}"\n}\n`;
  const config = parseOrThrow(base);
  const pluginsRaw = config.plugins;
  const plugins: unknown[] = Array.isArray(pluginsRaw) ? [...pluginsRaw] : [];

  const exists = plugins.some((p) => samePath(p, pluginPath));

  if (cmd === "status") {
    console.log(`Config: ${configPath}${missing ? " (missing)" : ""}`);
    console.log(`Plugin: ${pluginPath}`);
    console.log(`Installed: ${exists ? "YES" : "NO"}`);
    if (Array.isArray(pluginsRaw)) console.log(`Plugins (${plugins.length}): ${plugins.map(String).join(", ") || "(none)"}`);
    else console.log("Plugins: (no plugins array)");
    return;
  }

  if (cmd === "install") {
    if (exists) {
      console.log(`Already installed in ${configPath}`);
      console.log(`Plugin: ${pluginPath}`);
      return;
    }
    const next = [...plugins, pluginPath];
    const formatting = detectIndent(base);
    let updated = applyEdits(base, modify(base, ["plugins"], next, { formattingOptions: formatting }));
    const eol = detectNewline(base);
    if (!updated.endsWith("\n")) updated += eol;
    parseOrThrow(updated);
    await atomicWrite(configPath, bom + updated);
    console.log(`Installed plugin in ${configPath}`);
    console.log(`Plugin: ${pluginPath}`);
    console.log("Next: restart/reload OpenCode TUI, then run /sound");
    return;
  }

  // uninstall
  if (!exists) {
    console.log(`Not installed (nothing to remove) in ${configPath}`);
    console.log(`Plugin: ${pluginPath}`);
    return;
  }
  const next = plugins.filter((p) => !samePath(p, pluginPath));
  const formatting = detectIndent(base);
  let updated = applyEdits(base, modify(base, ["plugins"], next, { formattingOptions: formatting }));
  const eol = detectNewline(base);
  if (!updated.endsWith("\n")) updated += eol;
  parseOrThrow(updated);
  await atomicWrite(configPath, bom + updated);
  console.log(`Uninstalled plugin from ${configPath}`);
  console.log(`Removed: ${pluginPath}`);
  console.log("Next: restart/reload OpenCode TUI.");
}

main().catch((err) => {
  console.error(`Error: ${err?.message ?? String(err)}`);
  process.exit(1);
});
