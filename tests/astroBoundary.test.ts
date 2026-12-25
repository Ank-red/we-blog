import { describe, expect, mock, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(?:ts|svelte|js|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("we-blog: Astro 境界完全分離", () => {
  test("astro:content への依存が src/astro.ts と型定義 (src/env.d.ts) のみに隔離されている", () => {
    const srcFiles = collectSourceFiles(join(REPO_ROOT, "src"));
    const importers: string[] = [];

    for (const file of srcFiles) {
      const content = readFileSync(file, "utf8");
      if (content.includes("astro:content")) {
        importers.push(file.slice(REPO_ROOT.length + 1).replace(/\\/g, "/"));
      }
    }

    expect(importers.sort()).toEqual(["src/astro.ts", "src/env.d.ts"]);
  });

  test("package.json#exports に ./astro と ./core と ./cms が dist/ 出力先で正しく定義されている", () => {
    const pkg = JSON.parse(
      readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
    ) as {
      exports: Record<
        string,
        { types?: string; svelte?: string; default?: string }
      >;
    };

    expect(pkg.exports["."]).toEqual({
      types: "./dist/index.d.ts",
      svelte: "./dist/index.js",
      default: "./dist/index.js",
    });
    expect(pkg.exports["./astro"]).toEqual({
      types: "./dist/astro.d.ts",
      default: "./dist/astro.js",
    });
    expect(pkg.exports["./core"]).toEqual({
      types: "./dist/core/index.d.ts",
      default: "./dist/core/index.js",
    });
    expect(pkg.exports["./cms"]).toEqual({
      types: "./dist/views/Dashboard.svelte.d.ts",
      svelte: "./dist/views/Dashboard.svelte",
      default: "./dist/views/Dashboard.svelte",
    });
  });

  test("Astro 非導入環境（Bun 単体）でも ./core・./cms・src/index.ts が安全にインポートできる", async () => {
    const coreModule = await import("../src/core/index.ts");
    expect(typeof coreModule.parseArticleMarkdown).toBe("function");
    expect(typeof coreModule.buildArticleMarkdown).toBe("function");
    expect(typeof coreModule.sanitizePreviewUrl).toBe("function");
    expect(typeof coreModule.sanitizeSecretFromText).toBe("function");
    expect(typeof coreModule.WeBlogGithubClient).toBe("function");
    expect(typeof coreModule.getAdjacentPosts).toBe("function");

    const indexModule = await import("../src/index.ts");
    expect(typeof indexModule.parseArticleMarkdown).toBe("function");
    expect(typeof indexModule.WeBlogGithubClient).toBe("function");
    expect(typeof indexModule.getAdjacentPosts).toBe("function");
    expect("getArticleList" in indexModule).toBe(false);
    expect("getTagPaths" in indexModule).toBe(false);

    const cmsModule = await import("../src/views/Dashboard.svelte");
    expect(cmsModule.default).toBeDefined();
  });

  test("@ankred/we-blog/astro の getArticleList / getArticlePaths / getTagPaths / getCategoryPaths が下書きを既定除外する", async () => {
    const mockArticles = [
      {
        id: "published-1",
        data: {
          title: "公開記事 1",
          date: "2026-12-07",
          category: "開発",
          tags: ["Astro", "Svelte"],
          draft: false,
        },
        body: "公開本文 1",
      },
      {
        id: "draft-1",
        data: {
          title: "下書き記事",
          date: "2026-12-09",
          category: "秘密カテゴリ",
          tags: ["Astro", "下書き専用タグ"],
          draft: true,
        },
        body: "非公開本文",
      },
      {
        id: "urara-unlisted",
        data: {
          title: "Urara 非公開",
          date: "2026-12-08",
          category: "Urara非公開カテゴリ",
          tags: ["UnlistedOnly"],
          flags: ["unlisted"],
        },
        body: "Urara unlisted",
      },
    ];

    let capturedCollection = "";
    await mock.module("astro:content", () => ({
      getCollection: async (name: string) => {
        capturedCollection = name;
        return mockArticles;
      },
    }));

    const astroModule = await import("../src/astro.ts");

    const list = await astroModule.getArticleList();
    expect(capturedCollection).toBe("article");
    expect(list.map((a) => a.id)).toEqual(["published-1"]);

    const articlePaths = await astroModule.getArticlePaths();
    expect(articlePaths.map((p) => p.params.article)).toEqual(["published-1"]);

    // 下書き記事および下書き専用タグが getTagPaths から完全に除外されていること
    const tagPaths = await astroModule.getTagPaths();
    expect(tagPaths.map((p) => p.params.tag)).toEqual(["Astro", "Svelte"]);
    for (const entry of tagPaths) {
      expect(entry.props.articles.map((a) => a.id)).toEqual(["published-1"]);
    }

    const categoryPaths = await astroModule.getCategoryPaths();
    expect(categoryPaths.map((p) => p.params.category)).toEqual(["開発"]);

    // includeDrafts: true を明示したときのみ含まれること
    const withDraftsTags = await astroModule.getTagPaths({
      includeDrafts: true,
      collection: "blog",
    });
    expect(capturedCollection).toBe("blog");
    expect(withDraftsTags.map((p) => p.params.tag)).toContain("下書き専用タグ");
    expect(withDraftsTags.map((p) => p.params.tag)).toContain("UnlistedOnly");
  });
});
