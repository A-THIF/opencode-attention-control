import { readFile } from "node:fs/promises";
import { parse, printParseErrorCode, type ParseError } from "jsonc-parser";

export type AttentionSounds = Record<string, string | null | undefined>;

export type AttentionConfig = {
  sound?: boolean;
  volume?: number;
  notifications?: boolean;
  sound_pack?: string;
  sounds?: AttentionSounds;
};

export type CliConfig = {
  $schema?: string;
  attention?: AttentionConfig;
  plugins?: unknown;
  [key: string]: unknown;
};

export type ReadResult =
  | { ok: true; path: string; raw: string; config: CliConfig; missing: false }
  | { ok: true; path: string; raw: string; config: CliConfig; missing: true }
  | { ok: false; path: string; error: string; parseErrors?: ParseError[] };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export async function readCliConfig(path: string): Promise<ReadResult> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (err: any) {
    if (err && err.code === "ENOENT") {
      return {
        ok: true,
        path,
        raw: "",
        config: {},
        missing: true,
      };
    }
    return { ok: false, path, error: `Failed to read config: ${err?.message ?? String(err)}` };
  }

  const text = stripBom(raw);
  const parseErrors: ParseError[] = [];
  const parsed = parse(text, parseErrors, { allowTrailingComma: true });

  if (parseErrors.length > 0) {
    const detail = parseErrors
      .slice(0, 3)
      .map((e) => `${printParseErrorCode(e.error)}@${e.offset}`)
      .join(", ");
    return { ok: false, path, error: `Invalid JSON/JSONC (${detail})`, parseErrors };
  }

  if (!isObject(parsed)) {
    return { ok: false, path, error: "Config root must be a JSON object" };
  }

  const config = parsed as CliConfig;
  if (config.attention !== undefined && !isObject(config.attention)) {
    return { ok: false, path, error: '"attention" must be an object' };
  }

  return { ok: true, path, raw, config, missing: false };
}

export function getAttentionState(config: CliConfig) {
  const a = isObject(config.attention) ? (config.attention as AttentionConfig) : {};
  return {
    // null = key absent (OpenCode default applies); never guess a default.
    sound: typeof a.sound === "boolean" ? a.sound : null,
    volume: typeof a.volume === "number" && Number.isFinite(a.volume) ? clamp(a.volume, 0, 1) : null,
    doneSound: typeof a.sounds?.done === "string" ? (a.sounds.done as string) : null,
  };
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}
