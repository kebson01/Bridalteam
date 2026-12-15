import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * A "use server" file sends only its async functions to the browser. Anything
 * else it exports (a constant, a default state object) reaches a client
 * component as undefined. That is how /onboarding/invite crashed for every
 * signed-in couple: EMPTY_INVITE_TEAM_STATE lived in its actions file.
 * Types are fine: they vanish at build time.
 */
const ROOT = path.resolve(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name.startsWith(".")) return [];
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const serverActionFiles = ["app", "components", "lib"]
  .flatMap((d) => sourceFiles(path.join(ROOT, d)))
  .filter((f) => /^\s*(["'])use server\1;?/.test(readFileSync(f, "utf8")));

describe('"use server" files', () => {
  it("are found", () => {
    expect(serverActionFiles.length).toBeGreaterThan(0);
  });

  it.each(serverActionFiles.map((f) => [path.relative(ROOT, f)]))("%s exports only async functions", (rel) => {
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    const bad = [...src.matchAll(/^export\s+(?:const|let|var|class|enum)\s+(\w+)/gm)].map((m) => m[1]);
    const reexports = [...src.matchAll(/^export\s+(?!type\b)\{[^}]*\}\s+from/gm)].map((m) => m[0]);
    expect(bad, `${rel} must not export values`).toEqual([]);
    expect(reexports, `${rel} must not re-export values`).toEqual([]);
  });
});
