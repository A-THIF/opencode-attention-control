import os from "node:os";
import path from "node:path";

export function getCliConfigPath(): string {
  const xdg = process.env.XDG_CONFIG_HOME?.trim();
  const configRoot = xdg ? path.resolve(xdg) : path.join(os.homedir(), ".config");
  return path.join(configRoot, "opencode", "cli.json");
}

export function expandHome(input: string): string {
  if (input === "~") return os.homedir();
  if (input.startsWith("~/") || input.startsWith("~\\")) {
    return path.join(os.homedir(), input.slice(2));
  }
  return input;
}
