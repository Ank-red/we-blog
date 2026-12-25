import { describe, expect, test } from "bun:test";
import type { Component } from "svelte";
import {
  DEFAULT_BEERCSS_THEME_TOKENS,
  resolveTheme,
  themeTokensToStyleString,
  WE_BLOG_THEME_SLOT_NAMES,
  WeBlogThemeRegistry,
} from "../src/core/themeRegistry.ts";
import type {
  WeBlogCompleteThemePackage,
  WeBlogThemePackage,
  WeBlogThemeSlotName,
  WeBlogThemeSlotPropsMap,
  WeBlogThemeSlots,
} from "../src/core/themeRegistry.ts";

function createDummyComponent<K extends WeBlogThemeSlotName>(
  tag: string,
): Component<WeBlogThemeSlotPropsMap[K]> {
  const fn = (() => ({ tag })) as unknown as Component<
    WeBlogThemeSlotPropsMap[K]
  >;
  Object.defineProperty(fn, "name", { value: tag });
  return fn;
}

function createDefaultSlots(): WeBlogThemeSlots {
  return {
    SiteShell: createDummyComponent<"SiteShell">("DefaultSiteShell"),
    SiteHeader: createDummyComponent<"SiteHeader">("DefaultSiteHeader"),
    SiteFooter: createDummyComponent<"SiteFooter">("DefaultSiteFooter"),
    ArticleCard: createDummyComponent<"ArticleCard">("DefaultArticleCard"),
    ArticleListView: createDummyComponent<"ArticleListView">(
      "DefaultArticleListView",
    ),
    ArticleDetailView: createDummyComponent<"ArticleDetailView">(
      "DefaultArticleDetailView",
    ),
    PaginationNav: createDummyComponent<"PaginationNav">(
      "DefaultPaginationNav",
    ),
    TagList: createDummyComponent<"TagList">("DefaultTagList"),
    SearchBox: createDummyComponent<"SearchBox">("DefaultSearchBox"),
    ReaderThemeToggle: createDummyComponent<"ReaderThemeToggle">(
      "DefaultReaderThemeToggle",
    ),
  };
}

function createDefaultTheme(): WeBlogCompleteThemePackage {
  return {
    id: "beercss-default",
    name: "BeerCSS Default",
    version: "1.0.0",
    sourceFormat: "we-blog",
    tokens: { ...DEFAULT_BEERCSS_THEME_TOKENS },
    components: createDefaultSlots(),
  };
}

describe("we-blog: themeRegistry & resolveTheme", () => {
  test("優先順位 (templateOverrides > activeTheme > defaultTheme) でスロットと診断メタを解決する", () => {
    const defaultTheme = createDefaultTheme();
    const themeHeader = createDummyComponent<"SiteHeader">("ThemeSiteHeader");
    const themeCard = createDummyComponent<"ArticleCard">("ThemeArticleCard");
    const templateCard = createDummyComponent<"ArticleCard">(
      "TemplateArticleCard",
    );
    const templateFooter =
      createDummyComponent<"SiteFooter">("TemplateSiteFooter");

    const customTheme: WeBlogThemePackage = {
      id: "custom-minimal",
      name: "Custom Minimal",
      version: "1.0.0",
      sourceFormat: "we-blog",
      tokens: {
        "--we-blog-primary": "#0055aa",
        "--we-blog-radius-card": "0.25rem",
      },
      components: {
        SiteHeader: themeHeader,
        ArticleCard: themeCard,
      },
    };

    const resolved = resolveTheme({
      defaultTheme,
      activeTheme: customTheme,
      siteThemeConfig: {
        activeThemeId: "custom-minimal",
        secondaryColor: "#224466",
      },
      templateOverrides: {
        components: {
          ArticleCard: templateCard,
          SiteFooter: templateFooter,
        },
        tokens: {
          "--we-blog-primary": "#ff3366",
          "--we-blog-radius-button": "0.5rem",
        },
      },
    });

    expect(resolved.activeThemeId).toBe("custom-minimal");
    expect(resolved.themeName).toBe("Custom Minimal");

    // 最優先: テンプレート側オーバーライド
    expect(resolved.components.ArticleCard).toBe(templateCard);
    expect(resolved.resolvedSources.ArticleCard).toBe("template");
    expect(resolved.components.SiteFooter).toBe(templateFooter);
    expect(resolved.resolvedSources.SiteFooter).toBe("template");

    // 第 2 優先: 登録テーマパッケージ
    expect(resolved.components.SiteHeader).toBe(themeHeader);
    expect(resolved.resolvedSources.SiteHeader).toBe("theme");

    // 第 3 優先（フォールバック）: 内蔵デフォルトテーマ
    expect(resolved.components.SiteShell).toBe(
      defaultTheme.components.SiteShell,
    );
    expect(resolved.resolvedSources.SiteShell).toBe("default");
    expect(resolved.components.SearchBox).toBe(
      defaultTheme.components.SearchBox,
    );
    expect(resolved.resolvedSources.SearchBox).toBe("default");

    // 全 10 スロットが漏れなく解決されている
    for (const slot of WE_BLOG_THEME_SLOT_NAMES) {
      expect(resolved.components[slot]).toBeDefined();
      expect(["template", "theme", "default"]).toContain(
        resolved.resolvedSources[slot],
      );
    }

    // トークンの優先順位検証
    expect(resolved.tokens["--we-blog-primary"]).toBe("#ff3366");
    expect(resolved.resolvedTokenSources["--we-blog-primary"]).toBe("template");
    expect(resolved.tokens["--we-blog-radius-card"]).toBe("0.25rem");
    expect(resolved.resolvedTokenSources["--we-blog-radius-card"]).toBe(
      "theme",
    );
    expect(resolved.tokens["--we-blog-secondary"]).toBe("#224466");
    expect(resolved.resolvedTokenSources["--we-blog-secondary"]).toBe("theme");
    expect(resolved.tokens["--we-blog-surface"]).toBe(
      DEFAULT_BEERCSS_THEME_TOKENS["--we-blog-surface"],
    );
    expect(resolved.resolvedTokenSources["--we-blog-surface"]).toBe("default");
  });

  test("WeBlogThemeRegistry が登録・一覧・取得・未登録 ID の既定フォールバックを正しく扱う", () => {
    const defaultTheme = createDefaultTheme();
    const registry = new WeBlogThemeRegistry(defaultTheme);
    const altCard = createDummyComponent<"ArticleCard">("AltCard");

    registry.register({
      id: "editorial",
      name: "Editorial",
      version: "0.2.0",
      sourceFormat: "we-blog",
      components: { ArticleCard: altCard },
    });

    expect(registry.list().map((t) => t.id)).toEqual([
      "beercss-default",
      "editorial",
    ]);
    expect(registry.get("editorial")?.name).toBe("Editorial");
    expect(registry.unregister("beercss-default")).toBe(false);

    const fromSiteConfig = registry.resolve({
      siteThemeConfig: { activeThemeId: "editorial" },
    });
    expect(fromSiteConfig.activeThemeId).toBe("editorial");
    expect(fromSiteConfig.components.ArticleCard).toBe(altCard);
    expect(fromSiteConfig.resolvedSources.ArticleCard).toBe("theme");
    expect(fromSiteConfig.resolvedSources.TagList).toBe("default");

    // 未登録 ID は内蔵デフォルトへ安全にフォールバック
    const fallback = registry.resolve({
      siteThemeConfig: { activeThemeId: "does-not-exist" },
    });
    expect(fallback.activeThemeId).toBe("beercss-default");
    expect(fallback.resolvedSources.ArticleCard).toBe("default");

    expect(registry.unregister("editorial")).toBe(true);
    expect(registry.get("editorial")).toBeUndefined();
  });

  test("themeTokensToStyleString が CSS 変数宣言文字列を生成し危険なトークンを遮断する", () => {
    const style = themeTokensToStyleString({
      "--we-blog-primary": "#123456",
      "--we-blog-radius-card": "1rem",
      "--we-blog-secondary": "   ",
      "--we-blog-accent": "red; background: url(https://evil.example/leak)",
      "--we-blog-font-sans": '"Noto Sans JP", sans-serif',
      "--bad;prop": "#fff",
    } as Record<`--${string}`, string>);
    expect(style).toBe(
      '--we-blog-primary: #123456; --we-blog-radius-card: 1rem; --we-blog-font-sans: "Noto Sans JP", sans-serif',
    );
    expect(style).not.toContain("evil.example");
    expect(style).not.toContain("--bad");
  });

  test("[WB-04] resolveTheme が siteThemeConfig の不正カラーや危険トークンによるスタイル注入を遮断する", () => {
    const defaultTheme = createDefaultTheme();
    const resolved = resolveTheme({
      defaultTheme,
      siteThemeConfig: {
        primaryColor: "#112233; background: url(https://evil.example/p)",
        secondaryColor: "javascript:alert(1)",
      },
      templateOverrides: {
        tokens: {
          "--we-blog-accent": "blue; } body { display: none",
          "--we-blog-radius-card": "0.5rem",
        },
      },
    });

    expect(resolved.tokens["--we-blog-primary"]).toBe(
      DEFAULT_BEERCSS_THEME_TOKENS["--we-blog-primary"],
    );
    expect(resolved.tokens["--we-blog-secondary"]).toBe(
      DEFAULT_BEERCSS_THEME_TOKENS["--we-blog-secondary"],
    );
    expect(resolved.tokens["--we-blog-accent"]).toBeUndefined();
    expect(resolved.tokens["--we-blog-radius-card"]).toBe("0.5rem");
  });
});
