/**
 * The root entry and `./mcp` must load with no framework installed: the framework packages are optional
 * peers, used only by the `./<framework>` subpaths. Checks the built `dist` (the root `pnpm test` builds
 * first), both by walking its import graph and by importing it from a folder that has only the package's
 * real dependencies.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(pkgDir, "dist");
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const FRAMEWORKS = ["ai-sdk", "anthropic", "genkit", "google-genai", "langchain", "llamaindex", "mastra", "openai-agents"];
const built = existsSync(join(dist, "index.js"));

/** Bare specifiers reachable from `entry` through static and dynamic imports. */
function reachable(entry: string): Set<string> {
  const bare = new Set<string>();
  const seen = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s+)"([^"\n]+)"/gm)) {
      const spec = m[1]!;
      if (spec.startsWith(".")) walk(resolve(dirname(file), spec));
      else bare.add(spec);
    }
  };
  walk(entry);
  return bare;
}

/** `@scope/name/sub` → `@scope/name`, `name/sub` → `name`. */
const packageOf = (spec: string) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/");

/** The environment minus anything that adds module search paths (pnpm's bin shims set NODE_PATH). */
function cleanEnv(): NodeJS.ProcessEnv {
  const { NODE_PATH: _p, NODE_OPTIONS: _o, ...env } = process.env;
  return env;
}

describe.skipIf(!built)("entry points without frameworks", () => {
  const peers = Object.keys(pkg.peerDependencies ?? {});
  const deps = Object.keys(pkg.dependencies ?? {});

  it("every framework peer is optional", () => {
    for (const p of peers) expect(pkg.peerDependenciesMeta?.[p]?.optional, p).toBe(true);
  });

  it("exports every framework subpath", () => {
    for (const id of FRAMEWORKS) {
      expect(pkg.exports[`./${id}`]).toEqual({ types: `./dist/${id}/index.d.ts`, import: `./dist/${id}/index.js` });
      expect(existsSync(join(dist, id, "index.js")), id).toBe(true);
    }
  });

  for (const entry of ["index.js", "mcp/index.js", "cli.js"]) {
    it(`dist/${entry} reaches only node builtins and real dependencies`, () => {
      const pkgs = [...reachable(join(dist, entry))].filter((s) => !s.startsWith("node:")).map(packageOf);
      for (const p of pkgs) expect(deps, `${entry} imports ${p}`).toContain(p);
      for (const p of peers) expect(pkgs, `${entry} must not import ${p}`).not.toContain(p);
    });
  }

  let tmp: string | undefined;
  afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  });

  it("imports . and ./mcp where only the real dependencies are installed", () => {
    tmp = mkdtempSync(join(tmpdir(), "toolrouter-entry-"));
    const nm = join(tmp, "node_modules");
    const self = join(nm, "@tinyhumansai", "toolrouter");
    mkdirSync(self, { recursive: true });
    cpSync(dist, join(self, "dist"), { recursive: true });
    cpSync(join(pkgDir, "package.json"), join(self, "package.json"));
    // Each real dependency is linked by its real path, so it resolves its own dependencies from the store.
    for (const d of deps) {
      const root = realpathSync(join(pkgDir, "node_modules", d));
      mkdirSync(dirname(join(nm, d)), { recursive: true });
      symlinkSync(root, join(nm, d), "dir");
    }
    const script = `
      const root = await import("@tinyhumansai/toolrouter");
      const mcp = await import("@tinyhumansai/toolrouter/mcp");
      let missing = "";
      try { await import("@tinyhumansai/toolrouter/langchain"); } catch (e) { missing = e.code; }
      console.log(JSON.stringify({ root: typeof root.ToolRouter, version: root.VERSION, mcp: Object.keys(mcp).length > 0, missing }));
    `;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd: tmp, encoding: "utf8", env: cleanEnv() });
    expect(JSON.parse(out.trim())).toEqual({ root: "function", version: pkg.version, mcp: true, missing: "ERR_MODULE_NOT_FOUND" });
  });
});
