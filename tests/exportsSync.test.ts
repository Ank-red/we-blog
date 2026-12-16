import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { compile, compileModule } from "svelte/compiler";
import { buildWeBlogExports } from "../scripts/buildExports.ts";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const DIST_DIR = path.resolve(REPO_ROOT, "dist");

function listFilesRecursive(dir: string, root: string = dir): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(abs, root));
    } else {
      files.push(path.relative(root, abs).split(path.sep).join("/"));
    }
  }
  return files.sort();
}

describe("dist 公開成果物の同期・互換性検証", () => {
  test("dist/ が src/ から生成された最新成果物と完全一致していること", async () => {
    expect(existsSync(DIST_DIR)).toBe(true);
    const expected = await buildWeBlogExports(REPO_ROOT, {
      write: false,
      format: true,
    });
    const actualFiles = listFilesRecursive(DIST_DIR);
    expect(actualFiles).toEqual(Object.keys(expected).sort());

    for (const [rel, expectedContent] of Object.entries(expected)) {
      const actualContent = readFileSync(
        path.resolve(DIST_DIR, rel),
        "utf8",
      ).replace(/\r\n/g, "\n");
      expect(actualContent).toBe(expectedContent);
    }
  }, 30_000);

  test("dist/ の JS・Svelte ファイルに .ts 参照や import type が残っていないこと", () => {
    const files = listFilesRecursive(DIST_DIR);
    const runtimeFiles = files.filter(
      (f) => f.endsWith(".js") || f.endsWith(".svelte"),
    );
    expect(runtimeFiles.length).toBeGreaterThan(0);

    for (const rel of runtimeFiles) {
      const content = readFileSync(path.resolve(DIST_DIR, rel), "utf8");
      expect(content).not.toMatch(/\bfrom\s+["']\.[^"']+\.ts["']/);
      expect(content).not.toMatch(/\bimport\s+type\b/);
    }
  });

  test("dist/ 配下の astro:content 参照が dist/astro.js と dist/astro.d.ts のみに隔離されていること", () => {
    const files = listFilesRecursive(DIST_DIR);
    const importers: string[] = [];
    for (const rel of files) {
      const content = readFileSync(path.resolve(DIST_DIR, rel), "utf8");
      if (content.includes("astro:content")) {
        importers.push(rel);
      }
    }
    expect(importers.sort()).toEqual(["astro.d.ts", "astro.js"]);
  });

  test("dist/ 配下の .svelte.js が TS トランスパイラなしで compileModule() を直接通過すること", () => {
    const svelteModules = listFilesRecursive(DIST_DIR).filter((f) =>
      f.endsWith(".svelte.js"),
    );
    expect(svelteModules.length).toBeGreaterThan(0);

    for (const rel of svelteModules) {
      const content = readFileSync(path.resolve(DIST_DIR, rel), "utf8");
      const compiled = compileModule(content, {
        filename: rel,
        generate: "client",
      });
      expect(compiled.js.code.length).toBeGreaterThan(0);
    }
  });

  test("dist/ 配下の全 13 .svelte が TS プリプロセッサなしで compile() を直接通過すること", () => {
    const svelteComponents = listFilesRecursive(DIST_DIR).filter((f) =>
      f.endsWith(".svelte"),
    );
    expect(svelteComponents.length).toBe(13);

    for (const rel of svelteComponents) {
      const content = readFileSync(path.resolve(DIST_DIR, rel), "utf8");
      expect(content).not.toMatch(/<script[^>]*\blang=["']ts["']/);
      const compiled = compile(content, {
        filename: rel,
        generate: "client",
      });
      expect(compiled.js.code.length).toBeGreaterThan(0);
    }
  });
});
