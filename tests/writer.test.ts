import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, writeFile, stat, symlink, lstat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { updateCliConfig } from "../src/config/writer";
import { readCliConfig, getAttentionState } from "../src/config/reader";

async function tmpConfig(contents: string) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "oc-attn-test-"));
  const file = path.join(dir, "cli.json");
  await writeFile(file, contents, "utf8");
  return { dir, file };
}

const sample = `{
  // terminal preferences
  "$schema": "https://opencode.ai/v2/cli.json",
  "attention": {
    "sound": true,
    "volume": 0.5
  },
  "plugins": ["example-plugin"]
}
`;

describe("writer", () => {
  test("updates one key and keeps unrelated keys + comment text", async () => {
    const { file } = await tmpConfig(sample);
    const r = await updateCliConfig(file, ["attention", "sound"], false);
    expect(r.changed).toBe(true);
    const after = await readFile(file, "utf8");
    expect(after).toContain("// terminal preferences");
    expect(after).toContain('"sound": false');
    expect(after).toContain('"volume": 0.5');
    expect(after).toContain("example-plugin");
  });

  test("sets done sound and resets it to default (removes key)", async () => {
    const { file } = await tmpConfig(sample);
    await updateCliConfig(file, ["attention", "sounds", "done"], "C:/Windows/Media/notify.wav");
    let after = await readFile(file, "utf8");
    expect(after).toContain('"done": "C:/Windows/Media/notify.wav"');

    await updateCliConfig(file, ["attention", "sounds", "done"], undefined);
    after = await readFile(file, "utf8");
    expect(after).not.toContain("notify.wav");
  });

  test("no-op write reports changed=false", async () => {
    const { file } = await tmpConfig(sample);
    const r = await updateCliConfig(file, ["attention", "sound"], true);
    expect(r.changed).toBe(false);
  });

  test("creates a missing config with $schema", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oc-attn-test-"));
    const file = path.join(dir, "cli.json");
    const r = await updateCliConfig(file, ["attention", "volume"], 0.25);
    expect(r.changed).toBe(true);
    const after = await readFile(file, "utf8");
    expect(after).toContain("$schema");
    expect(after).toContain('"volume": 0.25');
  });

  test("refuses to overwrite invalid JSON (file left byte-identical)", async () => {
    const broken = `{ "attention": { "sound": tru }`;
    const { file } = await tmpConfig(broken);
    await expect(updateCliConfig(file, ["attention", "sound"], false)).rejects.toThrow();
    expect(await readFile(file, "utf8")).toBe(broken);
  });

  test("refuses non-object attention", async () => {
    const { file } = await tmpConfig(`{ "attention": true }\n`);
    await expect(updateCliConfig(file, ["attention", "sound"], false)).rejects.toThrow();
  });

  test("preserves CRLF line endings", async () => {
    const crlf = sample.replace(/\n/g, "\r\n");
    const { file } = await tmpConfig(crlf);
    await updateCliConfig(file, ["attention", "sound"], false);
    const after = await readFile(file, "utf8");
    expect(after).toContain("\r\n");
    expect(after).not.toMatch(/(^|[^\r])\n/);
  });

  test("preserves file mode", async () => {
    const { file } = await tmpConfig(sample);
    const { chmod } = await import("node:fs/promises");
    await chmod(file, 0o600);
    // Windows/NTFS ignores Unix modes, so compare before/after rather than
    // asserting an absolute 0o600 there.
    const before = (await stat(file)).mode & 0o777;
    await updateCliConfig(file, ["attention", "sound"], false);
    const mode = (await stat(file)).mode & 0o777;
    expect(mode).toBe(before);
  });

  test("writes through a symlink without replacing the link", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oc-attn-test-"));
    const real = path.join(dir, "real-cli.json");
    const link = path.join(dir, "cli.json");
    await writeFile(real, sample, "utf8");
    await symlink(real, link);

    await updateCliConfig(link, ["attention", "sound"], false);

    expect((await lstat(link)).isSymbolicLink()).toBe(true);
    const after = await readFile(real, "utf8");
    expect(after).toContain('"sound": false');
  });
});

describe("reader", () => {
  test("reads BOM-prefixed config", async () => {
    const { file } = await tmpConfig("\uFEFF" + sample);
    const res = await readCliConfig(file);
    expect(res.ok).toBe(true);
    if (res.ok) expect(getAttentionState(res.config).sound).toBe(true);
  });

  test("reports unset keys as null, not guessed defaults", async () => {
    const { file } = await tmpConfig(`{ "$schema": "https://opencode.ai/v2/cli.json" }\n`);
    const res = await readCliConfig(file);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const s = getAttentionState(res.config);
      expect(s.sound).toBeNull();
      expect(s.volume).toBeNull();
      expect(s.doneSound).toBeNull();
    }
  });

  test("missing file reports missing=true with empty config", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oc-attn-test-"));
    const res = await readCliConfig(path.join(dir, "nope.json"));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.missing).toBe(true);
  });
});
