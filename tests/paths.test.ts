import { describe, expect, test } from "bun:test";
import os from "node:os";
import path from "node:path";
import { expandHome, getCliConfigPath } from "../src/config/paths";

describe("paths", () => {
  test("expandHome expands ~", () => {
    expect(expandHome("~")).toBe(os.homedir());
  });

  test("expandHome expands ~/foo", () => {
    const out = expandHome("~/foo");
    expect(out.startsWith(os.homedir())).toBe(true);
    expect(out.endsWith(path.join("foo")) || out.endsWith("foo")).toBe(true);
  });

  test("getCliConfigPath ends with opencode/cli.json", () => {
    const p = getCliConfigPath();
    expect(p.replace(/\\/g, "/").endsWith(".config/opencode/cli.json") || p.replace(/\\/g, "/").endsWith("/opencode/cli.json")).toBe(true);
  });
});
