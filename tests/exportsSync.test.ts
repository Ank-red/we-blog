import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  listFilesRecursive,
  verifyDistExportsSync,
  verifyPackageJsonFiles,
} from "@ankred/toolkit-dev/packageVerify";
import { compile, compileModule } from "svelte/compiler";
import { buildWeBlogExports } from "../scripts/buildExports.ts";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const DIST_DIR = path.resolve(REPO_ROOT, "dist");

describe("dist 公開成果物の同期・互換性検証", () => {
  test("dist/ が src/ から生成された最新成果物と完全一致し、.ts 参照・import type・<script lang='ts'> を含まないこと", async () => {
    const expected = await buildWeBlogExports(REPO_ROOT, {
      write: false,
      format: true,
    });
    const result = verifyDistExportsSync({
      rootDir: REPO_ROOT,
      expectedFiles: expected,
    });
    expect(result.runtimeFiles.length).toBeGreaterThan(0);
  }, 30_000);

  test("package.json の公開ターゲットと files 収録に不整合がないこと", () => {
    const result = verifyPackageJsonFiles({ rootDir: REPO_ROOT });
    expect(result.checkedTargets.length).toBeGreaterThan(0);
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
      const compiled = compile(content, {
        filename: rel,
        generate: "client",
      });
      expect(compiled.js.code.length).toBeGreaterThan(0);
    }
  });
});
