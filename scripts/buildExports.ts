#!/usr/bin/env bun
/**
 * `@ankred/we-blog` 公開用 ESM・Svelte・型定義パッケージビルダー (`dist/`)
 *
 * `node_modules/@ankred/we-blog` 配下が Vite / Astro / `svelte-check` / `tsgo`
 * (TypeScript 7) から 直接読み込まれても TS 未変換エラーを起こさないよう、`src/`
 * のライブラリソースから以下を自動生成・検証する:
 *
 * 1. `.ts` -> `.js` + `.d.ts`（`Bun.Transpiler` + `tsc
 *    --emitDeclarationOnly`、`src/astro.ts` の `"astro:content"` 外部参照はそのまま維持）
 * 2. `.svelte.ts` -> 純粋 JS + Runes の `.svelte.js` +
 *    `.svelte.d.ts`（`compileModule()` 検証付き）
 * 3. `.svelte` -> `<script>` から TS 除去済みの `.svelte` + `.svelte.d.ts`（`compile()`
 *    検証付き）
 *
 * 生成と検証・整形はすべて一時ステージング領域で完結させ、全工程成功後にのみ `dist/` を 差し替えることで、途中失敗時に既存の `dist/`
 * が消滅・破損しない構造としている。
 */

import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { verifyDistExportsSync } from "@ankred/toolkit-dev/packageVerify";
import { compile, compileModule } from "svelte/compiler";

/** `buildWeBlogExports` のオプション */
export interface BuildExportsOptions {
  /** `dist/` へ実際に書き出すか（既定: `true`、`false` 時は一時領域で生成し内容を返す） */
  readonly write?: boolean;
  /** 生成後に `bun fmt` で整形するか（既定: `true`） */
  readonly format?: boolean;
}

interface ComponentDtsSpec {
  readonly relSveltePath: string;
  readonly dtsContent: string;
}

function makeReaderComponentDts(
  componentName: string,
  propsTypeName: string,
): string {
  return `import type { Component } from "svelte";
import type { ${propsTypeName} } from "../core/themeRegistry.js";

declare const ${componentName}: Component<${propsTypeName}>;
export default ${componentName};
`;
}

const DASHBOARD_DTS = `import type { Component } from "svelte";
import type {
  WeBlogCmsThemeConfig,
  WeBlogRepoConfig,
} from "../core/types.js";
import type { CmsSiteThemeChoice } from "../states/cmsState.svelte.js";

/** Dashboard コンポーネントが受け取る Props */
export interface WeBlogDashboardProps {
  repoConfig?: WeBlogRepoConfig;
  initialTheme?: Partial<WeBlogCmsThemeConfig>;
  siteThemePath?: string;
  availableSiteThemes?: readonly CmsSiteThemeChoice[];
}

declare const Dashboard: Component<WeBlogDashboardProps>;
export default Dashboard;
`;

function makeCmsSubViewDts(componentName: string): string {
  return `import type { Component } from "svelte";
import type { CmsDashboardState } from "../states/cmsState.svelte.js";

export interface ${componentName}Props {
  cms: CmsDashboardState;
}

declare const ${componentName}: Component<${componentName}Props>;
export default ${componentName};
`;
}

/** 全 13 Svelte コンポーネントの型定義テーブル */
const SVELTE_COMPONENT_DTS_SPECS: readonly ComponentDtsSpec[] = [
  {
    relSveltePath: "components/BarSiteFooter.svelte",
    dtsContent: makeReaderComponentDts(
      "BarSiteFooter",
      "WeBlogSiteFooterProps",
    ),
  },
  {
    relSveltePath: "components/BarSiteHeader.svelte",
    dtsContent: makeReaderComponentDts(
      "BarSiteHeader",
      "WeBlogSiteHeaderProps",
    ),
  },
  {
    relSveltePath: "components/BarSiteShell.svelte",
    dtsContent: makeReaderComponentDts("BarSiteShell", "WeBlogSiteShellProps"),
  },
  {
    relSveltePath: "components/CardArticle.svelte",
    dtsContent: makeReaderComponentDts("CardArticle", "WeBlogArticleCardProps"),
  },
  {
    relSveltePath: "components/ChipTagList.svelte",
    dtsContent: makeReaderComponentDts("ChipTagList", "WeBlogTagListProps"),
  },
  {
    relSveltePath: "components/FieldSearchBox.svelte",
    dtsContent: makeReaderComponentDts(
      "FieldSearchBox",
      "WeBlogSearchBoxProps",
    ),
  },
  {
    relSveltePath: "components/FieldThemeToggle.svelte",
    dtsContent: makeReaderComponentDts(
      "FieldThemeToggle",
      "WeBlogReaderThemeToggleProps",
    ),
  },
  {
    relSveltePath: "components/NavPagination.svelte",
    dtsContent: makeReaderComponentDts(
      "NavPagination",
      "WeBlogPaginationNavProps",
    ),
  },
  {
    relSveltePath: "views/ArticleDetail.svelte",
    dtsContent: makeReaderComponentDts(
      "ArticleDetail",
      "WeBlogArticleDetailViewProps",
    ),
  },
  {
    relSveltePath: "views/ArticleList.svelte",
    dtsContent: makeReaderComponentDts(
      "ArticleList",
      "WeBlogArticleListViewProps",
    ),
  },
  {
    relSveltePath: "views/Dashboard.svelte",
    dtsContent: DASHBOARD_DTS,
  },
  {
    relSveltePath: "views/DashboardArticleEditor.svelte",
    dtsContent: makeCmsSubViewDts("DashboardArticleEditor"),
  },
  {
    relSveltePath: "views/DashboardSettingsPanel.svelte",
    dtsContent: makeCmsSubViewDts("DashboardSettingsPanel"),
  },
];

const tsTranspiler = new Bun.Transpiler({
  loader: "ts",
});

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

/** 相対インポート／エクスポートの `.ts` / `.svelte.ts` 拡張子を `.js` / `.svelte.js` へ書き換える */
function rewriteRelativeTsExtensions(code: string): string {
  return code
    .replace(/(from\s+["']\.[^"']+)\.svelte\.ts(["'])/g, "$1.svelte.js$2")
    .replace(/(from\s+["']\.[^"']+)\.ts(["'])/g, "$1.js$2")
    .replace(
      /(import\s*\(\s*["']\.[^"']+)\.svelte\.ts(["']\s*\))/g,
      "$1.svelte.js$2",
    )
    .replace(/(import\s*\(\s*["']\.[^"']+)\.ts(["']\s*\))/g, "$1.js$2");
}

function transpileTypeScriptToJs(source: string, fileName: string): string {
  try {
    const js = tsTranspiler.transformSync(source);
    return rewriteRelativeTsExtensions(js.replace(/\r\n/g, "\n"));
  } catch (err) {
    throw new Error(
      `${fileName} のトランスパイルに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

function stripTsFromSvelteComponent(source: string, fileName: string): string {
  const normalized = source.replace(/\r\n/g, "\n");
  const scriptPattern =
    /<script(\s[^>]*?\blang=["']ts["'][^>]*)>([\s\S]*?)<\/script>/g;

  const transformed = normalized.replace(
    scriptPattern,
    (_fullMatch, rawAttrs: string, scriptBody: string) => {
      const cleanedAttrs = rawAttrs
        .replace(/\s*\blang=["']ts["']/g, "")
        .trimEnd();
      const jsBody = transpileTypeScriptToJs(scriptBody, `${fileName}.ts`);
      return `<script${cleanedAttrs}>\n${jsBody.trimEnd()}\n</script>`;
    },
  );

  // 変換結果が TS プリプロセッサなしでそのまま Svelte 5 コンパイル可能か検証
  try {
    compile(transformed, {
      filename: fileName,
      generate: "client",
    });
  } catch (err) {
    const frame =
      err && typeof err === "object" && "frame" in err
        ? (err as { frame?: unknown }).frame
        : undefined;
    const frameText = typeof frame === "string" ? `\n${frame}` : "";
    const message = err instanceof Error ? err.message : "unknown error";
    throw new Error(
      `${fileName} の Svelte コンパイルに失敗しました:\n${message}${frameText}`,
    );
  }

  return transformed;
}

function collectLibraryFiles(
  srcDir: string,
  currentDir: string = srcDir,
): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const absPath = path.join(currentDir, entry.name);
    const relPosix = toPosix(path.relative(srcDir, absPath));
    if (entry.isDirectory()) {
      results.push(...collectLibraryFiles(srcDir, absPath));
      continue;
    }
    if (relPosix.endsWith(".d.ts")) {
      continue;
    }
    if (relPosix.endsWith(".ts") || relPosix.endsWith(".svelte")) {
      results.push(relPosix);
    }
  }
  return results.sort();
}

function collectAllFilesRecursive(
  baseDir: string,
  currentDir: string = baseDir,
): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const absPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAllFilesRecursive(baseDir, absPath));
    } else {
      results.push(toPosix(path.relative(baseDir, absPath)));
    }
  }
  return results.sort();
}

/** ローカル `tsc` CLI（TypeScript 6 / TypeScript 7 ネイティブ両対応）で `.d.ts` を生成する */
function emitDeclarationFiles(params: {
  readonly rootDir: string;
  readonly srcDir: string;
  readonly tsRelPaths: readonly string[];
  readonly stageDir: string;
  readonly outDir: string;
}): void {
  const { rootDir, srcDir, tsRelPaths, stageDir, outDir } = params;
  const dtsSrcDir = path.join(stageDir, "src-dts");
  const dtsOutDir = path.join(stageDir, "dts-out");
  mkdirSync(dtsSrcDir, { recursive: true });
  mkdirSync(dtsOutDir, { recursive: true });

  for (const rel of tsRelPaths) {
    const dest = path.resolve(dtsSrcDir, rel);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(
      dest,
      readFileSync(path.resolve(srcDir, rel), "utf8"),
      "utf8",
    );
  }

  writeFileSync(
    path.resolve(dtsSrcDir, "env.d.ts"),
    readFileSync(path.resolve(srcDir, "env.d.ts"), "utf8"),
    "utf8",
  );

  for (const spec of SVELTE_COMPONENT_DTS_SPECS) {
    const arbitraryRel = spec.relSveltePath.replace(
      /\.svelte$/,
      ".d.svelte.ts",
    );
    const dest = path.resolve(dtsSrcDir, arbitraryRel);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, spec.dtsContent, "utf8");
  }

  const tsconfigPath = path.join(stageDir, "tsconfig.dts.json");
  const tsconfig = {
    compilerOptions: {
      target: "ESNext",
      module: "ESNext",
      moduleResolution: "bundler",
      lib: ["ESNext", "DOM", "DOM.Iterable"],
      allowImportingTsExtensions: true,
      allowArbitraryExtensions: true,
      verbatimModuleSyntax: true,
      strict: true,
      skipLibCheck: true,
      declaration: true,
      emitDeclarationOnly: true,
      rootDir: "./src-dts",
      outDir: "./dts-out",
    },
    include: ["./src-dts/**/*.ts"],
  };
  writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2), "utf8");

  const proc = Bun.spawnSync(
    ["bun", "--bun", "run", "tsc", "-p", tsconfigPath],
    {
      cwd: rootDir,
      stdout: "pipe",
      stderr: "pipe",
    },
  );

  if (proc.exitCode !== 0) {
    const stdout = new TextDecoder().decode(proc.stdout).trim();
    const stderr = new TextDecoder().decode(proc.stderr).trim();
    throw new Error(
      `型定義 (.d.ts) の生成に失敗しました:\n${[stdout, stderr].filter(Boolean).join("\n")}`,
    );
  }

  for (const rel of collectAllFilesRecursive(dtsOutDir)) {
    if (rel.endsWith(".d.svelte.d.ts")) {
      continue;
    }
    const content = readFileSync(path.resolve(dtsOutDir, rel), "utf8").replace(
      /\r\n/g,
      "\n",
    );
    const rewritten = rewriteRelativeTsExtensions(content);
    const destPath = path.resolve(outDir, rel);
    mkdirSync(path.dirname(destPath), { recursive: true });
    writeFileSync(destPath, rewritten, "utf8");
  }
}

/**
 * `src/` から公開用 `dist/`（純粋 ESM JS・Runes `.svelte.js`・TS 除去済み
 * `.svelte`・`.d.ts`）を生成する
 */
export async function buildWeBlogExports(
  rootDir: string = path.resolve(import.meta.dir, ".."),
  options: BuildExportsOptions = {},
): Promise<Record<string, string>> {
  const root = path.resolve(rootDir);
  const srcDir = path.resolve(root, "src");
  const shouldWrite = options.write ?? true;
  const shouldFormat = options.format ?? true;

  const cacheParent = path.resolve(root, "node_modules", ".cache");
  mkdirSync(cacheParent, { recursive: true });
  const stageDir = mkdtempSync(path.join(cacheParent, "we-blog-dts-"));
  const outDir = mkdtempSync(path.join(tmpdir(), "we-blog-exports-"));

  try {
    const libFiles = collectLibraryFiles(srcDir);
    const tsFiles: string[] = [];
    const seenSveltePaths = new Set<string>();

    for (const relPosix of libFiles) {
      const absInput = path.resolve(srcDir, relPosix);
      const source = readFileSync(absInput, "utf8");

      if (relPosix.endsWith(".svelte")) {
        seenSveltePaths.add(relPosix);
        const outPath = path.resolve(outDir, relPosix);
        mkdirSync(path.dirname(outPath), { recursive: true });
        const svelteOutput = stripTsFromSvelteComponent(source, relPosix);
        writeFileSync(outPath, svelteOutput, "utf8");
        continue;
      }

      if (relPosix.endsWith(".ts")) {
        tsFiles.push(relPosix);
        const outRel = relPosix.replace(/\.ts$/, ".js");
        const outPath = path.resolve(outDir, outRel);
        mkdirSync(path.dirname(outPath), { recursive: true });
        const jsOutput = transpileTypeScriptToJs(source, relPosix);

        if (outRel.endsWith(".svelte.js")) {
          compileModule(jsOutput, {
            filename: outRel,
            generate: "client",
          });
        }

        writeFileSync(outPath, jsOutput, "utf8");
      }
    }

    // 型定義テーブルと実コンポーネント集合の過不足を検証
    const specPaths = new Set(
      SVELTE_COMPONENT_DTS_SPECS.map((s) => s.relSveltePath),
    );
    for (const found of seenSveltePaths) {
      if (!specPaths.has(found)) {
        throw new Error(
          `SVELTE_COMPONENT_DTS_SPECS に未登録の Svelte コンポーネントがあります: ${found}`,
        );
      }
    }

    emitDeclarationFiles({
      rootDir: root,
      srcDir,
      tsRelPaths: tsFiles,
      stageDir,
      outDir,
    });

    // 全 13 Svelte コンポーネントの型定義（.svelte.d.ts + .d.svelte.ts）を出力
    for (const spec of SVELTE_COMPONENT_DTS_SPECS) {
      const svelteDtsPath = path.resolve(outDir, `${spec.relSveltePath}.d.ts`);
      const arbitraryDtsPath = path.resolve(
        outDir,
        spec.relSveltePath.replace(/\.svelte$/, ".d.svelte.ts"),
      );
      mkdirSync(path.dirname(svelteDtsPath), { recursive: true });
      writeFileSync(svelteDtsPath, spec.dtsContent, "utf8");
      writeFileSync(arbitraryDtsPath, spec.dtsContent, "utf8");
    }

    const emittedFiles = collectAllFilesRecursive(outDir);
    if (shouldFormat && emittedFiles.length > 0) {
      const fmtProc = Bun.spawnSync(
        ["bun", "fmt", "--no-script", "--", ...emittedFiles],
        {
          cwd: outDir,
          stdout: "pipe",
          stderr: "pipe",
        },
      );
      if (fmtProc.exitCode !== 0) {
        const stderr = new TextDecoder().decode(fmtProc.stderr).trim();
        throw new Error(
          `dist/ の bun fmt に失敗しました: ${stderr || `exitCode=${fmtProc.exitCode}`}`,
        );
      }
    }

    const outputs: Record<string, string> = {};
    for (const rel of emittedFiles) {
      outputs[rel] = readFileSync(path.resolve(outDir, rel), "utf8").replace(
        /\r\n/g,
        "\n",
      );
    }

    if (shouldWrite) {
      const distDir = path.resolve(root, "dist");
      rmSync(distDir, { recursive: true, force: true });
      cpSync(outDir, distDir, { recursive: true });
    }

    return outputs;
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const checkOnly = process.argv.slice(2).includes("--check");
  const rootDir = path.resolve(import.meta.dir, "..");
  try {
    if (checkOnly) {
      const expectedFiles = await buildWeBlogExports(rootDir, {
        write: false,
        format: true,
      });
      verifyDistExportsSync({ rootDir, expectedFiles });
      console.log("✅ dist/ と src/ の公開成果物は完全に同期しています");
    } else {
      const outputs = await buildWeBlogExports(rootDir);
      const count = Object.keys(outputs).length;
      console.log(
        `✅ 公開用パッケージ成果物を生成しました (dist/: ${count} ファイル)`,
      );
    }
  } catch (err) {
    console.error(
      `[build:exports][エラー] ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }
}
