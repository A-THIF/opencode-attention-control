import { readFile, writeFile, rename, stat, chmod, mkdir, unlink, realpath } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import {
  applyEdits,
  modify,
  parse,
  parseTree,
  findNodeAtLocation,
  printParseErrorCode,
  type Edit,
  type FormattingOptions,
  type Node as JsoncNode,
  type ParseError,
} from "jsonc-parser";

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

function indentUnit(formatting: FormattingOptions): string {
  return formatting.insertSpaces === false ? "\t" : " ".repeat(formatting.tabSize ?? 2);
}

/** Whitespace at the start of the line containing `offset`, or null if the
 *  offset is not the first non-whitespace thing on its line. */
function lineIndentAt(text: string, offset: number): string | null {
  const start = text.lastIndexOf("\n", Math.max(0, offset - 1)) + 1;
  const slice = text.slice(start, offset);
  return /^[ \t]*$/.test(slice) ? slice : null;
}

function isSingleLine(text: string, node: JsoncNode): boolean {
  return !text.slice(node.offset, node.offset + node.length).includes("\n");
}

function formatValue(value: unknown, pad: string, unit: string, eol: string, singleLine: boolean): string {
  if (singleLine || value === null || typeof value !== "object" || Array.isArray(value)) {
    return JSON.stringify(value);
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "{}";
  const lines = entries.map(
    ([k, v]) => `${pad}${unit}${JSON.stringify(k)}: ${formatValue(v, pad + unit, unit, eol, false)}`,
  );
  return `{${eol}${lines.join(`,${eol}`)}${eol}${pad}}`;
}

function propText(key: string, value: unknown, childPad: string, unit: string, eol: string, singleLine: boolean): string {
  return `${JSON.stringify(key)}: ${formatValue(value, childPad, unit, eol, singleLine)}`;
}

/**
 * Insert a new property into an existing object node using insert-only edits.
 * Existing text is never re-emitted, so neighbouring values, comments and
 * formatting stay byte-identical. Returns null when the caller should fall
 * back to jsonc-parser's modify() (exotic comment layouts).
 */
function insertIntoObject(
  text: string,
  parent: JsoncNode,
  key: string,
  value: unknown,
  formatting: FormattingOptions,
  eol: string,
): string | null {
  const unit = indentUnit(formatting);
  const children = parent.children ?? [];
  const single = isSingleLine(text, parent);
  const parentPad = lineIndentAt(text, parent.offset) ?? "";

  if (children.length === 0) {
    const insertOffset = parent.offset + 1; // just after "{"
    if (single) {
      const content = propText(key, value, parentPad, unit, eol, true);
      return applyEdits(text, [{ offset: insertOffset, length: 0, content }]);
    }
    const childPad = parentPad + unit;
    const content = `${eol}${childPad}${propText(key, value, childPad, unit, eol, false)}`;
    return applyEdits(text, [{ offset: insertOffset, length: 0, content }]);
  }

  const firstIndent = lineIndentAt(text, children[0].offset);
  const childPad = firstIndent ?? parentPad + unit;
  const last = children[children.length - 1];
  const propEnd = last.offset + last.length;
  const parentClose = parent.offset + parent.length - 1; // index of "}"
  const segment = text.slice(propEnd, parentClose);

  if (single) {
    const commaRel = segment.indexOf(",");
    const hasComma = commaRel >= 0 && /^[ \t]*,/.test(segment.slice(commaRel - 1 < 0 ? 0 : 0)) && segment.trimStart().startsWith(",");
    const prop = propText(key, value, childPad, unit, eol, true);
    if (hasComma) {
      return applyEdits(text, [{ offset: propEnd + commaRel + 1, length: 0, content: ` ${prop}` }]);
    }
    return applyEdits(text, [{ offset: propEnd, length: 0, content: `, ${prop}` }]);
  }

  if (segment.includes("/*")) return null; // exotic — let modify() handle it

  const trimmedStart = segment.length - segment.trimStart().length;
  const hasComma = segment.slice(trimmedStart).startsWith(",");
  const prop = propText(key, value, childPad, unit, eol, false);

  const newlineMatch = segment.match(/\r?\n/);
  const localEol = newlineMatch ? newlineMatch[0] : eol;

  if (hasComma) {
    const edits: Edit[] = [{ offset: propEnd + trimmedStart + 1, length: 0, content: `${localEol}${childPad}${prop}` }];
    return applyEdits(text, edits);
  }

  const commentIdx = segment.indexOf("//");
  const nlIndex = newlineMatch?.index;
  if (commentIdx >= 0 && newlineMatch && nlIndex !== undefined && commentIdx < nlIndex) {
    // Trailing line comment after the last property: the comma must go right
    // after the value (before the comment), the new property after the line.
    const newlineEnd = propEnd + nlIndex + newlineMatch[0].length;
    const edits: Edit[] = [
      { offset: propEnd, length: 0, content: "," },
      { offset: newlineEnd, length: 0, content: `${childPad}${prop}${localEol}` },
    ];
    return applyEdits(text, edits);
  }

  return applyEdits(text, [{ offset: propEnd, length: 0, content: `,${localEol}${childPad}${prop}` }]);
}

function parseTreeOrThrow(text: string): JsoncNode {
  const errors: ParseError[] = [];
  const root = parseTree(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || !root) throw new Error("Invalid JSON/JSONC");
  return root;
}

function findPropertyNode(root: JsoncNode, jsonPath: (string | number)[]): JsoncNode | undefined {
  if (jsonPath.length === 0) return undefined;
  const parent = findNodeAtLocation(root, jsonPath.slice(0, -1));
  if (!parent || parent.type !== "object") return undefined;
  const key = jsonPath[jsonPath.length - 1];
  return (parent.children ?? []).find(
    (p) => p.type === "property" && p.children?.[0]?.value === key,
  );
}

function deleteProperty(text: string, jsonPath: (string | number)[]): string {
  const root = parseTreeOrThrow(text);
  const prop = findPropertyNode(root, jsonPath);
  if (!prop) return text;
  const parent = findNodeAtLocation(root, jsonPath.slice(0, -1));
  const siblings = parent?.children ?? [];
  const idx = siblings.findIndex((s) => s.offset === prop.offset && s.length === prop.length);
  if (idx < 0) return text;

  // Comments between the previous property and this one: deleting a range
  // would swallow them, so let modify() handle that exotic layout.
  if (idx > 0) {
    const prev = siblings[idx - 1];
    const between = text.slice(prev.offset + prev.length, prop.offset);
    if (between.includes("//") || between.includes("/*")) {
      return applyEdits(text, modify(text, jsonPath, undefined, {}));
    }
    const from = prev.offset + prev.length;
    const to = prop.offset + prop.length;
    return applyEdits(text, [{ offset: from, length: to - from, content: "" }]);
  }

  if (siblings.length === 1) {
    return applyEdits(text, [{ offset: prop.offset, length: prop.length, content: "" }]);
  }
  const next = siblings[idx + 1];
  return applyEdits(text, [{ offset: prop.offset, length: next.offset - prop.offset, content: "" }]);
}

function setOrDelete(
  text: string,
  jsonPath: (string | number)[],
  value: unknown,
  formatting: FormattingOptions,
  eol: string,
): string {
  const root = parseTreeOrThrow(text);

  // Existing intermediate segments must be objects (e.g. "sounds" must not
  // be a string we silently duplicate).
  for (let i = 1; i < jsonPath.length; i++) {
    const node = findNodeAtLocation(root, jsonPath.slice(0, i));
    if (node && node.type !== "object") {
      throw new Error(`"${jsonPath.slice(0, i).join(".")}" must be an object`);
    }
  }

  if (value === undefined) {
    let result = deleteProperty(text, jsonPath);
    let curPath = [...jsonPath];
    // Clean up parents left empty by the deletion (e.g. an empty "sounds").
    while (curPath.length > 1) {
      const parentPath = curPath.slice(0, -1);
      const parentNode = findNodeAtLocation(parseTreeOrThrow(result), parentPath);
      if (parentNode?.type === "object" && (parentNode.children?.length ?? 0) === 0) {
        result = deleteProperty(result, parentPath);
        curPath = parentPath;
      } else {
        break;
      }
    }
    return result;
  }

  const propNode = findPropertyNode(root, jsonPath);
  if (propNode) {
    const valueNode = propNode.children?.[1];
    if (!valueNode) return applyEdits(text, modify(text, jsonPath, value as JsonValue, { formattingOptions: formatting }));
    return applyEdits(text, [{ offset: valueNode.offset, length: valueNode.length, content: JSON.stringify(value) }]);
  }

  // Insert: find deepest existing ancestor object.
  let ancestor: JsoncNode = root;
  let ancestorPath: (string | number)[] = [];
  for (let i = jsonPath.length - 1; i >= 0; i--) {
    const prefix = jsonPath.slice(0, i);
    const node = findNodeAtLocation(root, prefix);
    if (node?.type === "object") {
      ancestor = node;
      ancestorPath = prefix;
      break;
    }
  }
  const remaining = jsonPath.slice(ancestorPath.length);
  let nestedValue: unknown = value;
  for (let j = remaining.length - 1; j >= 1; j--) {
    nestedValue = { [String(remaining[j])]: nestedValue };
  }
  const inserted = insertIntoObject(text, ancestor, String(remaining[0]), nestedValue, formatting, eol);
  if (inserted === null) {
    return applyEdits(text, modify(text, jsonPath, value as JsonValue, { formattingOptions: formatting }));
  }
  return inserted;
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
  // Resolve symlinks (e.g. dotfile-manager setups) so a rename does not
  // replace the link itself with a regular file.
  let realTarget = target;
  try {
    realTarget = await realpath(target);
  } catch {
    // new file — keep the requested path
  }
  const dir = path.dirname(realTarget);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.tmp-${process.pid}-${randomBytes(4).toString("hex")}.attention-control`);
  let mode: number | undefined;
  try {
    const s = await stat(realTarget);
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
      await rename(tmp, realTarget);
      return;
    } catch (err: any) {
      const code = err?.code;
      const retryable = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (!retryable || i === delays.length) {
        // fallback: try in-place write to the real target
        try {
          await writeFile(realTarget, content, { encoding: "utf8", mode });
          try { await unlink(tmp); } catch {}
          return;
        } catch {
          try { await unlink(tmp); } catch {}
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

  let updated: string;
  try {
    updated = setOrDelete(base, jsonPath, value, formatting, eol);
  } catch (err: any) {
    if (String(err?.message ?? "").includes("must be an object")) throw err;
    // Exotic layouts the insert-only path declines: fall back to modify().
    updated = applyEdits(base, modify(base, jsonPath, value as JsonValue, { formattingOptions: formatting }));
  }

  // No whole-file EOL normalisation: untouched bytes (including mixed line
  // endings elsewhere) are preserved; inserted text already uses `eol`.
  if (!updated.endsWith("\n")) updated += eol;

  // No-op guard (also avoid creating a config file for a no-op/delete of a missing key)
  if (updated === base) return { changed: false, path: configPath };

  // Validate result
  parseOrThrow(updated);

  await atomicWrite(configPath, bom + updated);
  return { changed: true, path: configPath };
}
