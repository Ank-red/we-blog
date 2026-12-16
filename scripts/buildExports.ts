#!/usr/bin/env bun
/**
 * `@ankred/we-blog` 公開用 ESM・Svelte・型定義パッケージビルダー (`dist/`)
 *
 * `node_modules/@ankred/we-blog` 配下が Vite / Astro / `svelte-check` / `tsgo` から
 * 直接読み込まれても TS 未変換エラーを起こさないよう、`src/` のライブラリソースから以下を自動生成・検証する:
 *   1. `.ts` -> `.js` + `.d.ts`（`src/astro.ts` の `"astro:content"` 外部参照はそのまま維持）
 *   2. `.svelte.ts` -> 純粋 JS + Runes の `.svelte.js` + `.svelte.d.ts`（`compileModule()` 検証付き）
 *   3. `.svelte` -> `<script>` から TS 除去済みの `.svelte` + `.svelte.d.ts`（`compile()` 検証付き）
 */

import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { compile, compileModule } from "svelte/compiler";
import ts from "typescript";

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
  const result = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
      useDefineForClassFields: true,
      removeComments: false,
    },
    reportDiagnostics: true,
  });

  if (result.diagnostics && result.diagnostics.length > 0) {
    const messages = result.diagnostics
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))
      .join("\n");
    throw new Error(`${fileName} のトランスパイルに失敗しました:\n${messages}`);
  }

  return rewriteRelativeTsExtensions(result.outputText.replace(/\r\n/g, "\n"));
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
    const detail =
      err && typeof err === "object" && "frame" in err
        ? `${err instanceof Error ? err.message : String(err)}\n${String((err as { frame?: unknown }).frame ?? "")}`
        : err instanceof Error
          ? err.message
          : String(err);
    throw new Error(
      `${fileName} の Svelte コンパイルに失敗しました:\n${detail}`,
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

function emitDeclarationFiles(
  srcDir: string,
  tsRelPaths: readonly string[],
  targetDir: string,
): void {
  const envDtsPath = path.resolve(srcDir, "env.d.ts");

  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    allowImportingTsExtensions: true,
    allowArbitraryExtensions: true,
    verbatimModuleSyntax: true,
    strict: true,
    skipLibCheck: true,
    declaration: true,
    emitDeclarationOnly: true,
    rootDir: srcDir,
    outDir: targetDir,
  };

  const baseHost = ts.createCompilerHost(compilerOptions);
  const virtualFiles = new Map<string, string>();
  const virtualRootNames: string[] = [];

  for (const spec of SVELTE_COMPONENT_DTS_SPECS) {
    const arbitraryRel = spec.relSveltePath.replace(
      /\.svelte$/,
      ".d.svelte.ts",
    );
    const absVirtualPath = path.resolve(srcDir, arbitraryRel);
    virtualFiles.set(path.normalize(absVirtualPath), spec.dtsContent);
    virtualRootNames.push(absVirtualPath);
  }

  const customHost: ts.CompilerHost = {
    ...baseHost,
    fileExists(fileName: string): boolean {
      if (virtualFiles.has(path.normalize(fileName))) {
        return true;
      }
      return baseHost.fileExists(fileName);
    },
    readFile(fileName: string): string | undefined {
      const virtual = virtualFiles.get(path.normalize(fileName));
      if (virtual !== undefined) {
        return virtual;
      }
      return baseHost.readFile(fileName);
    },
    getSourceFile(
      fileName: string,
      languageVersionOrOptions: ts.ScriptTarget | ts.CreateSourceFileOptions,
      onError?: (message: string) => void,
      shouldCreateNewSourceFile?: boolean,
    ): ts.SourceFile | undefined {
      const virtual = virtualFiles.get(path.normalize(fileName));
      if (virtual !== undefined) {
        return ts.createSourceFile(fileName, virtual, languageVersionOrOptions);
      }
      return baseHost.getSourceFile(
        fileName,
        languageVersionOrOptions,
        onError,
        shouldCreateNewSourceFile,
      );
    },
    writeFile(fileName: string, text: string): void {
      const rel = toPosix(path.relative(targetDir, fileName));
      if (rel.endsWith(".d.svelte.d.ts")) {
        return;
      }
      mkdirSync(path.dirname(fileName), { recursive: true });
      const rewritten = rewriteRelativeTsExtensions(
        text.replace(/\r\n/g, "\n"),
      );
      writeFileSync(fileName, rewritten, "utf8");
    },
  };

  const rootNames = [
    envDtsPath,
    ...virtualRootNames,
    ...tsRelPaths.map((rel) => path.resolve(srcDir, rel)),
  ];
  const program = ts.createProgram(rootNames, compilerOptions, customHost);
  const emitResult = program.emit();

  if (emitResult.emitSkipped) {
    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .concat(emitResult.diagnostics)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))
      .join("\n");
    throw new Error(`型定義 (.d.ts) の生成に失敗しました:\n${diagnostics}`);
  }
}

/**
 * `src/` から公開用 `dist/`（純粋 ESM JS・Runes `.svelte.js`・TS 除去済み `.svelte`・`.d.ts`）を生成する
 */
export async function buildWeBlogExports(
  rootDir: string = path.resolve(import.meta.dir, ".."),
  options: BuildExportsOptions = {},
): Promise<Record<string, string>> {
  const root = path.resolve(rootDir);
  const srcDir = path.resolve(root, "src");
  const shouldWrite = options.write ?? true;
  const shouldFormat = options.format ?? true;

  const targetDir = shouldWrite
    ? path.resolve(root, "dist")
    : mkdtempSync(path.join(tmpdir(), "we-blog-exports-"));

  try {
    if (shouldWrite) {
      rmSync(targetDir, { recursive: true, force: true });
    }
    mkdirSync(targetDir, { recursive: true });

    const libFiles = collectLibraryFiles(srcDir);
    const tsFiles: string[] = [];
    const seenSveltePaths = new Set<string>();

    for (const relPosix of libFiles) {
      const absInput = path.resolve(srcDir, relPosix);
      const source = readFileSync(absInput, "utf8");

      if (relPosix.endsWith(".svelte")) {
        seenSveltePaths.add(relPosix);
        const outPath = path.resolve(targetDir, relPosix);
        mkdirSync(path.dirname(outPath), { recursive: true });
        const svelteOutput = stripTsFromSvelteComponent(source, relPosix);
        writeFileSync(outPath, svelteOutput, "utf8");
        continue;
      }

      if (relPosix.endsWith(".ts")) {
        tsFiles.push(relPosix);
        const outRel = relPosix.replace(/\.ts$/, ".js");
        const outPath = path.resolve(targetDir, outRel);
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

    emitDeclarationFiles(srcDir, tsFiles, targetDir);

    // 全 13 Svelte コンポーネントの型定義（.svelte.d.ts + .d.svelte.ts）を出力
    for (const spec of SVELTE_COMPONENT_DTS_SPECS) {
      const svelteDtsPath = path.resolve(
        targetDir,
        `${spec.relSveltePath}.d.ts`,
      );
      const arbitraryDtsPath = path.resolve(
        targetDir,
        spec.relSveltePath.replace(/\.svelte$/, ".d.svelte.ts"),
      );
      mkdirSync(path.dirname(svelteDtsPath), { recursive: true });
      writeFileSync(svelteDtsPath, spec.dtsContent, "utf8");
      writeFileSync(arbitraryDtsPath, spec.dtsContent, "utf8");
    }

    const emittedFiles = collectAllFilesRecursive(targetDir);
    if (shouldFormat && emittedFiles.length > 0) {
      const fmtProc = Bun.spawnSync(["bun", "fmt", "--", ...emittedFiles], {
        cwd: targetDir,
        stdout: "pipe",
        stderr: "pipe",
      });
      if (fmtProc.exitCode !== 0) {
        const stderr = new TextDecoder().decode(fmtProc.stderr).trim();
        throw new Error(
          `dist/ の bun fmt に失敗しました: ${stderr || `exitCode=${fmtProc.exitCode}`}`,
        );
      }
    }

    const outputs: Record<string, string> = {};
    for (const rel of emittedFiles) {
      outputs[rel] = readFileSync(path.resolve(targetDir, rel), "utf8").replace(
        /\r\n/g,
        "\n",
      );
    }
    return outputs;
  } finally {
    if (!shouldWrite) {
      rmSync(targetDir, { recursive: true, force: true });
    }
  }
}

if (import.meta.main) {
  try {
    const outputs = await buildWeBlogExports();
    const count = Object.keys(outputs).length;
    console.log(
      `✅ 公開用パッケージ成果物を生成しました (dist/: ${count} ファイル)`,
    );
  } catch (err) {
    console.error(
      `[build:exports][エラー] ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }
}
