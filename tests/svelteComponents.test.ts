import { describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Component } from "svelte";
import { compile, compileModule } from "svelte/compiler";
import { render } from "svelte/server";
import type {
  WeBlogThemeSlotName,
  WeBlogThemeSlotPropsMap,
} from "../src/core/themeRegistry.ts";
import type { WeBlogArticleEntry } from "../src/core/types.ts";

const REPO_ROOT = resolve(import.meta.dir, "..");
const SRC_ROOT = join(REPO_ROOT, "src");

const EXPECTED_SVELTE_FILES = [
  "src/cms/CmsArticleEditor.svelte",
  "src/cms/CmsSettingsPanel.svelte",
  "src/cms/Dashboard.svelte",
  "src/themes/default/ArticleCard.svelte",
  "src/themes/default/ArticleDetailView.svelte",
  "src/themes/default/ArticleListView.svelte",
  "src/themes/default/PaginationNav.svelte",
  "src/themes/default/ReaderThemeToggle.svelte",
  "src/themes/default/SearchBox.svelte",
  "src/themes/default/SiteFooter.svelte",
  "src/themes/default/SiteHeader.svelte",
  "src/themes/default/SiteShell.svelte",
  "src/themes/default/TagList.svelte",
] as const;

const tsTranspiler = new Bun.Transpiler({ loader: "ts" });
const SSR_NAMESPACE = "we-blog-svelte-ssr";
const SSR_MODULE_NAMESPACE = "we-blog-svelte-module-ssr";

function stripNamespacePrefix(importer: string): string {
  if (importer.startsWith(`${SSR_NAMESPACE}:`)) {
    return importer.slice(SSR_NAMESPACE.length + 1);
  }
  if (importer.startsWith(`${SSR_MODULE_NAMESPACE}:`)) {
    return importer.slice(SSR_MODULE_NAMESPACE.length + 1);
  }
  return importer;
}

function isSsrImporter(importer: string): boolean {
  return (
    importer.startsWith(`${SSR_NAMESPACE}:`) ||
    importer.startsWith(`${SSR_MODULE_NAMESPACE}:`)
  );
}

plugin({
  name: "we-blog-svelte-ssr-isolated-loader",
  setup(build) {
    // テストからの `?ssr` 指定、または SSR コンパイル済みコンポーネント配下の相対 `.svelte` インポートを専用 namespace へ隔離
    build.onResolve({ filter: /\.svelte(?:\?ssr)?$/ }, (args) => {
      if (!args.path.endsWith("?ssr") && !isSsrImporter(args.importer)) {
        return undefined;
      }
      const cleanRel = args.path.replace(/\?ssr$/, "");
      const baseDir = args.importer
        ? dirname(stripNamespacePrefix(args.importer))
        : resolve(import.meta.dir);
      return {
        path: resolve(baseDir, cleanRel),
        namespace: SSR_NAMESPACE,
      };
    });

    build.onResolve({ filter: /\.svelte\.ts$/ }, (args) => {
      if (!isSsrImporter(args.importer)) return undefined;
      const baseDir = dirname(stripNamespacePrefix(args.importer));
      return {
        path: resolve(baseDir, args.path),
        namespace: SSR_MODULE_NAMESPACE,
      };
    });

    build.onResolve({ filter: /^\.\.?\/.*\.ts$/ }, (args) => {
      if (!isSsrImporter(args.importer) || args.path.endsWith(".svelte.ts")) {
        return undefined;
      }
      const baseDir = dirname(stripNamespacePrefix(args.importer));
      return {
        path: resolve(baseDir, args.path),
        namespace: "file",
      };
    });

    build.onResolve({ filter: /^svelte(?:\/.*)?$/ }, (args) => {
      if (!isSsrImporter(args.importer)) return undefined;
      return {
        path: Bun.resolveSync(args.path, REPO_ROOT),
        namespace: "file",
      };
    });

    build.onLoad({ filter: /.*/, namespace: SSR_MODULE_NAMESPACE }, (args) => {
      const tsSource = readFileSync(args.path, "utf8");
      const jsSource = tsTranspiler.transformSync(tsSource);
      const compiled = compileModule(jsSource, {
        filename: args.path,
        generate: "server",
      });
      return { contents: compiled.js.code, loader: "js" };
    });

    build.onLoad({ filter: /.*/, namespace: SSR_NAMESPACE }, (args) => {
      const source = readFileSync(args.path, "utf8");
      const compiled = compile(source, {
        filename: args.path,
        generate: "server",
      });
      return { contents: compiled.js.code, loader: "js" };
    });
  },
});

async function loadSsrSlotComponent<K extends WeBlogThemeSlotName>(
  relFromTestDir: string,
): Promise<Component<WeBlogThemeSlotPropsMap[K]>> {
  const mod = (await import(`${relFromTestDir}?ssr`)) as {
    default: Component<WeBlogThemeSlotPropsMap[K]>;
  };
  return mod.default;
}

async function loadSsrEmptyPropsComponent(
  relFromTestDir: string,
): Promise<Component<Record<string, never>>> {
  const mod = (await import(`${relFromTestDir}?ssr`)) as {
    default: Component<Record<string, never>>;
  };
  return mod.default;
}

function collectSvelteFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSvelteFiles(full));
    } else if (entry.name.endsWith(".svelte")) {
      results.push(full.slice(REPO_ROOT.length + 1).replace(/\\/g, "/"));
    }
  }
  return results.sort();
}

describe("we-blog: 全 13 Svelte コンポーネントコンパイル・SSR セキュリティ検証", () => {
  test("src/ 配下の全 13 .svelte コンポーネントが client/server 両方でエラー 0・警告 0・astro:content 非依存でコンパイルできる", () => {
    const actualFiles = collectSvelteFiles(SRC_ROOT);
    expect(actualFiles).toEqual([...EXPECTED_SVELTE_FILES]);
    expect(actualFiles.length).toBe(13);

    for (const rel of actualFiles) {
      const abs = join(REPO_ROOT, rel);
      const source = readFileSync(abs, "utf8");

      const clientCompiled = compile(source, {
        filename: abs,
        generate: "client",
      });
      expect(clientCompiled.warnings).toEqual([]);
      expect(clientCompiled.js.code).not.toContain("astro:content");
      expect(clientCompiled.js.code.length).toBeGreaterThan(100);

      const serverCompiled = compile(source, {
        filename: abs,
        generate: "server",
      });
      expect(serverCompiled.warnings).toEqual([]);
      expect(serverCompiled.js.code).not.toContain("astro:content");
      expect(serverCompiled.js.code.length).toBeGreaterThan(100);
    }
  });

  test("SiteHeader / SiteFooter / ArticleCard / ArticleDetailView / SiteShell が危険 URL・bodyHtml XSS・CSS トークン注入を完全遮断する", async () => {
    const SiteHeader = await loadSsrSlotComponent<"SiteHeader">(
      "../src/themes/default/SiteHeader.svelte",
    );
    const SiteFooter = await loadSsrSlotComponent<"SiteFooter">(
      "../src/themes/default/SiteFooter.svelte",
    );
    const ArticleCard = await loadSsrSlotComponent<"ArticleCard">(
      "../src/themes/default/ArticleCard.svelte",
    );
    const ArticleDetailView = await loadSsrSlotComponent<"ArticleDetailView">(
      "../src/themes/default/ArticleDetailView.svelte",
    );
    const SiteShell = await loadSsrSlotComponent<"SiteShell">(
      "../src/themes/default/SiteShell.svelte",
    );

    const headerRendered = render(SiteHeader, {
      props: {
        siteTitle: "Security Test",
        homeHref: "javascript:alert(1)",
        navLinks: [
          { label: "Home", href: "/posts" },
          { label: "EvilJS", href: "javascript:alert(2)" },
          { label: "EvilProto", href: "//evil.example/phish" },
          { label: "Mail", href: "mailto:admin@example.com" },
        ],
      },
    });
    expect(headerRendered.body).toContain('href="/"');
    expect(headerRendered.body).toContain('href="/posts"');
    expect(headerRendered.body).toContain('href="mailto:admin@example.com"');
    expect(headerRendered.body).not.toContain("javascript:");
    expect(headerRendered.body).not.toContain("//evil.example");

    const footerRendered = render(SiteFooter, {
      props: {
        siteTitle: "Security Test",
        rssHref: "javascript:alert(1)",
        links: [
          { label: "Safe", href: "https://example.com" },
          { label: "Bad", href: "vbscript:msgbox(1)" },
        ],
      },
    });
    expect(footerRendered.body).toContain('href="https://example.com"');
    expect(footerRendered.body).not.toContain("javascript:");
    expect(footerRendered.body).not.toContain("vbscript:");
    expect(footerRendered.body).not.toContain("application/rss+xml");

    const maliciousArticle: WeBlogArticleEntry = {
      id: "sec-post",
      data: {
        title: "セキュリティ記事",
        date: "2026-12-08",
        cover: "javascript:alert(1)",
        category: "セキュリティ",
        tags: ["XSS"],
      },
      body: "安全本文",
    };

    const cardRendered = render(ArticleCard, {
      props: {
        article: maliciousArticle,
        href: "data:text/html,<script>alert(1)</script>",
        tagBasePath: "javascript:evil()",
        categoryBasePath: "//evil.example/cat",
      },
    });
    expect(cardRendered.body).toContain('href="/article/sec-post"');
    expect(cardRendered.body).not.toContain("javascript:");
    expect(cardRendered.body).not.toContain("data:text/html");
    expect(cardRendered.body).not.toContain("//evil.example");
    expect(cardRendered.body).not.toContain("<img");

    const detailRendered = render(ArticleDetailView, {
      props: {
        article: {
          ...maliciousArticle,
          data: {
            ...maliciousArticle.data,
            cover: "//evil.example/track.png",
          },
        },
        bodyHtml:
          '<p onclick="alert(1)">本文</p><script>alert(9)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)" target="_blank">危険リンク</a><a href="https://example.com/ok" target="_blank">安全リンク</a>',
      },
    });
    expect(detailRendered.body).toContain("<p>本文</p>");
    expect(detailRendered.body).toContain(
      '<a href="https://example.com/ok" target="_blank" rel="noopener noreferrer">安全リンク</a>',
    );
    expect(detailRendered.body).not.toContain("<script>");
    expect(detailRendered.body).not.toContain("onclick");
    expect(detailRendered.body).not.toContain("onerror");
    expect(detailRendered.body).not.toContain("javascript:");
    expect(detailRendered.body).not.toContain("//evil.example");

    const shellRendered = render(SiteShell, {
      props: {
        siteMeta: { title: "Safe Site" },
        tokens: {
          "--we-blog-primary": "#112233",
          "--we-blog-secondary": "red; background: url(https://evil.example/x)",
          "--we-blog-accent": "blue} body{display:none",
        },
      },
    });
    expect(shellRendered.body).toContain("--we-blog-primary: #112233");
    expect(shellRendered.body).not.toContain("evil.example");
    expect(shellRendered.body).not.toContain("display:none");
  });

  test("PaginationNav が大量ページで省略記号を表示し、Dashboard が検索ラベルとモーダル ARIA 属性を出力する", async () => {
    const PaginationNav = await loadSsrSlotComponent<"PaginationNav">(
      "../src/themes/default/PaginationNav.svelte",
    );
    const Dashboard = await loadSsrEmptyPropsComponent(
      "../src/cms/Dashboard.svelte",
    );

    const pagRendered = render(PaginationNav, {
      props: {
        page: 10,
        totalPages: 25,
        buildPageHref: (p) => `/page/${p}`,
      },
    });
    expect(pagRendered.body).toContain("we-blog-page-ellipsis");
    expect(pagRendered.body).toContain('href="/page/1"');
    expect(pagRendered.body).toContain('href="/page/10"');
    expect(pagRendered.body).toContain('href="/page/25"');
    expect(pagRendered.body).not.toContain('href="/page/5"');

    // buildPageHref が危険 URL を返した場合はリンク化しない
    const unsafePagRendered = render(PaginationNav, {
      props: {
        page: 1,
        totalPages: 3,
        buildPageHref: () => "javascript:alert(1)",
      },
    });
    expect(unsafePagRendered.body).not.toContain("javascript:");

    // Dashboard.svelte のソース構造検証（#wb-list-search ラベル & 削除 dialog ARIA）
    const dashboardSource = readFileSync(
      join(REPO_ROOT, "src/cms/Dashboard.svelte"),
      "utf8",
    );
    expect(dashboardSource).toContain('for="wb-list-search"');
    expect(dashboardSource).toContain('aria-modal="true"');
    expect(dashboardSource).toContain('event.key === "Escape"');
    expect(dashboardSource).toContain('event.key === "Tab"');

    const dashRendered = render(Dashboard, { props: {} });
    expect(dashRendered.body).toContain("We-Blog CMS");
    expect(dashRendered.body).toContain('for="wb-list-search"');
  });

  test("全グリッド定義が minmax(min(100%, ...), 1fr) を採用し 390px モバイル横溢れを防止している", () => {
    for (const rel of [
      "src/themes/default/ArticleListView.svelte",
      "src/themes/default/ArticleDetailView.svelte",
      "src/cms/CmsArticleEditor.svelte",
    ]) {
      const source = readFileSync(join(REPO_ROOT, rel), "utf8");
      expect(source).not.toMatch(/minmax\(\s*\d+px\s*,/);
      expect(source).toContain("minmax(min(100%,");
    }
  });
});
