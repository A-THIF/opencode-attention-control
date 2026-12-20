import { readFile, writeFile, rename, stat, chmod, open } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { applyEdits, modify, parse, printParseErrorCode, type FormattingOptions, type ParseError } from "jsonc-parser";

const SCHEMA = "https://opencode.ai/v2/cli.json";

type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
type JsonObject = { [key: string]: JsonValue };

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

function detectIndent(text: string): FormattingOptions {
  const match = text.match(/^[ \t]+(?=")/m);
  if (match?.[0]?.includes("\t")) return { insertSpaces: false, tabSize: 1, eol: detectNewline(text) };
  const size = match?.[0]?.length && match[0].length > 0 ? match[0].length : 2;
  return { insertSpaces: true, tabSize: size, eol: detectNewline(text) };
}

function normalizeEol(text: string, eol: "\n" | "\r\n") {
  const normalized = text.replace(/\r\n/g, "\n");
  return eol === "\r\n" ? normalized.replace(/\n/g, "\r\n") : normalized;
}

async function readRawConfig(configPath: string): Promise<{ raw: string; missing: boolean }> {
  try {
    const raw = await readFile(configPath, "utf8");
    return { raw, missing: false };
  } catch (err: any) {
    if (err?.code === "ENOENT") return { raw: "", missing: true };
    throw err;
  }
}

function ensureBaseConfig(raw: string): string {
  if (raw.trim().length > 0) return raw;
  return `{\n  "$schema": "${SCHEMA}"\n}\n`;
}

function parseOrThrow(raw: string): Record<string, unknown> {
  const errors: ParseError[] = [];
  const parsed = parse(raw, errors, { allowTrailingComma: true });
  if (errors.length > 0) {
    const detail = errors.slice(0, 3).map((e) => `${printParseErrorCode(e.error)}@${e.offset}`).join(", ");
    throw new Error(`Invalid JSON/JSONC (${detail})`);
  }
  if (!isObject(parsed)) throw new Error("Config root must be a JSON object");
  if (parsed.attention !== undefined && !isObject(parsed.attention)) {
    throw new Error('"attention" must be an object');
  }
  return parsed;
}

async function atomicWrite(target: string, content: string) {
  const dir = path.dirname(target);
  await import("node:fs/promises").then(m => m.mkdir(dir, { recursive: true }));
  const tmp = path.join(dir, `.tmp-${process.pid}-${randomBytes(4).toString("hex")}.attention-control`);
  let mode: number | undefined;
  try {
    const s = await stat(target);
    mode = s.mode & 0o777;
  } catch {
    // new file
  }

  await writeFile(tmp, content, { encoding: "utf8", mode });
  if (mode !== undefined) {
    try { await chmod(tmp, mode); } catch { /* best effort */ }
  }

  const delays = [50, 100, 200, 400];
  for (let i = 0; i <= delays.length; i++) {
    try {
      await rename(tmp, target);
      return;
    } catch (err: any) {
      const code = err?.code;
      const retryable = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (!retryable || i === delays.length) {
        // fallback: try in-place write
        try {
          await writeFile(target, content, { encoding: "utf8", mode });
          try { await (await open(tmp, "r")).close(); } catch {}
          try { const { unlink } = await import("node:fs/promises"); await unlink(tmp); } catch {}
          return;
        } catch {
          try { const { unlink } = await import("node:fs/promises"); await unlink(tmp); } catch {}
          throw err;
        }
      }
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
}

export async function updateCliConfig(
  configPath: string,
  jsonPath: (string | number)[],
  value: unknown,
): Promise<{ changed: boolean; path: string }> {
  const { raw, missing } = await readRawConfig(configPath);
  const { bom, text } = stripBom(raw);
  const base = ensureBaseConfig(text);
  const eol = detectNewline(base);
  const formatting = detectIndent(base);

  // Validate before editing
  parseOrThrow(base);

  const edits = modify(base, jsonPath, value as JsonValue, { formattingOptions: formatting });
  if (edits.length === 0) {
    return { changed: false, path: configPath };
  }

  let updated = applyEdits(base, edits);
  updated = normalizeEol(updated, eol);
  if (!updated.endsWith(eol)) updated += eol;

  // Don't create an empty/broken file; also no-op guard
  if (updated === base && !missing) return { changed: false, path: configPath };

  // Validate result
  parseOrThrow(updated);

  await atomicWrite(configPath, bom + updated);
  return { changed: true, path: configPath };
}

export async function readForEdit(configPath: string) {
  const { raw, missing } = await readRawConfig(configPath);
  const { text } = stripBom(raw);
  const base = ensureBaseConfig(text);
  const config = parseOrThrow(base);
  return { raw: base, missing, config };
}

