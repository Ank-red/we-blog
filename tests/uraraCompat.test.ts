import { describe, expect, test } from "bun:test";
import type { Component } from "svelte";
import {
  DEFAULT_BEERCSS_THEME_TOKENS,
  type WeBlogCompleteThemePackage,
  WeBlogThemeRegistry,
  type WeBlogThemeSlotName,
  type WeBlogThemeSlotPropsMap,
  type WeBlogThemeSlots,
} from "../src/core/themeRegistry.ts";
import {
  convertUraraThemeTokens,
  createUraraCompatTheme,
  fromUraraFrontmatter,
  normalizeArticleWithUrara,
  toUraraFrontmatter,
} from "../src/core/uraraCompat.ts";

function createStub<K extends WeBlogThemeSlotName>(
  name: string,
): Component<WeBlogThemeSlotPropsMap[K]> {
  return (() => ({ name })) as unknown as Component<WeBlogThemeSlotPropsMap[K]>;
}

function createBaseDefaultTheme(): WeBlogCompleteThemePackage {
  const components: WeBlogThemeSlots = {
    SiteShell: createStub<"SiteShell">("DefaultSiteShell"),
    SiteHeader: createStub<"SiteHeader">("DefaultSiteHeader"),
    SiteFooter: createStub<"SiteFooter">("DefaultSiteFooter"),
    ArticleCard: createStub<"ArticleCard">("DefaultArticleCard"),
    ArticleListView: createStub<"ArticleListView">("DefaultArticleListView"),
    ArticleDetailView: createStub<"ArticleDetailView">(
      "DefaultArticleDetailView",
    ),
    PaginationNav: createStub<"PaginationNav">("DefaultPaginationNav"),
    TagList: createStub<"TagList">("DefaultTagList"),
    SearchBox: createStub<"SearchBox">("DefaultSearchBox"),
    ReaderThemeToggle: createStub<"ReaderThemeToggle">(
      "DefaultReaderThemeToggle",
    ),
  };
  return {
    id: "beercss-default",
    name: "BeerCSS Default",
    version: "1.0.0",
    sourceFormat: "we-blog",
    tokens: { ...DEFAULT_BEERCSS_THEME_TOKENS },
    components,
  };
}

describe("we-blog: uraraCompat", () => {
  test("fromUraraFrontmatter が Urara 形式（published/created/summary/image/flags）を We-Blog 形式へ変換する", () => {
    const converted = fromUraraFrontmatter({
      title: "Urara テスト記事",
      created: "2026-11-01",
      published: "2026-11-05",
      updated: "2026-11-10",
      summary: "Urara の要約文です",
      image: "/images/urara.png",
      alt: "カバー代替文",
      tags: ["Urara", "Svelte", "Urara"],
      flags: ["unlisted"],
      in_reply_to: "https://example.com/post/1",
      toc: true,
    });

    expect(converted.title).toBe("Urara テスト記事");
    expect(converted.date).toBe("2026-11-05");
    expect(converted.updatedAt).toBe("2026-11-10");
    expect(converted.description).toBe("Urara の要約文です");
    expect(converted.cover).toBe("/images/urara.png");
    expect(converted.alt).toBe("カバー代替文");
    expect(converted.tags).toEqual(["Urara", "Svelte"]);
    expect(converted.draft).toBe(true);
    expect(converted.in_reply_to).toBe("https://example.com/post/1");
    expect(converted.toc).toBe(true);
  });

  test("toUraraFrontmatter が We-Blog 形式から Urara 形式へ双方向変換し draft を flags へ反映する", () => {
    const uraraDraft = toUraraFrontmatter({
      title: "下書き記事",
      date: "2026-12-07",
      updatedAt: "2026-12-08",
      description: "概要テキスト",
      cover: "/images/hero.webp",
      tags: ["Astro", "We-Blog"],
      draft: true,
      toc: false,
    });

    expect(uraraDraft.title).toBe("下書き記事");
    expect(uraraDraft.created).toBe("2026-12-07");
    expect(uraraDraft.published).toBe("2026-12-07");
    expect(uraraDraft.updated).toBe("2026-12-08");
    expect(uraraDraft.summary).toBe("概要テキスト");
    expect(uraraDraft.image).toBe("/images/hero.webp");
    expect(uraraDraft.flags).toContain("unlisted");
    expect(uraraDraft.toc).toBe(false);

    // draft: false の場合は unlisted/draft フラグを除去する
    const uraraPublic = toUraraFrontmatter({
      title: "公開記事",
      date: "2026-12-07",
      draft: false,
      flags: ["unlisted", "featured"],
    });
    expect(uraraPublic.flags).toEqual(["featured"]);
  });

  test("normalizeArticleWithUrara が Urara 記事エントリを標準項目付きへ補完し We-Blog 記事はそのまま維持する", () => {
    const uraraEntry = normalizeArticleWithUrara({
      id: "urara-post",
      data: {
        title: "Urara 由来",
        created: "2026-10-01",
        summary: "Urara 記事",
        image: "/img/u.png",
        flags: ["unlisted"],
      },
      body: "本文",
    });

    expect(uraraEntry.data.date).toBe("2026-10-01");
    expect(uraraEntry.data.description).toBe("Urara 記事");
    expect(uraraEntry.data.cover).toBe("/img/u.png");
    expect(uraraEntry.data.draft).toBe(true);

    const nativeEntry = normalizeArticleWithUrara({
      id: "native-post",
      data: {
        title: "We-Blog 標準",
        date: "2026-12-07",
        description: "標準概要",
        draft: false,
      },
      body: "標準本文",
    });
    expect(nativeEntry.data.date).toBe("2026-12-07");
    expect(nativeEntry.data.description).toBe("標準概要");
    expect(nativeEntry.data.draft).toBe(false);
  });

  test("convertUraraThemeTokens と createUraraCompatTheme で DaisyUI トークンを変換しレジストリへ登録・解決できる", () => {
    const tokens = convertUraraThemeTokens({
      id: "urara-cupcake",
      name: "Urara Cupcake",
      tokens: {
        primary: "#65c3c8",
        primaryContent: "#102022",
        secondary: "#ef9fbc",
        accent: "#eeaf3a",
        neutral: "#291334",
        base100: "#faf7f5",
        base200: "#efeae6",
        baseContent: "#291334",
        roundedBox: "1rem",
        roundedBtn: "1.9rem",
      },
    });

    expect(tokens["--we-blog-primary"]).toBe("#65c3c8");
    expect(tokens["--we-blog-secondary"]).toBe("#ef9fbc");
    expect(tokens["--we-blog-accent"]).toBe("#eeaf3a");
    expect(tokens["--we-blog-surface"]).toBe("#faf7f5");
    expect(tokens["--we-blog-surface-variant"]).toBe("#efeae6");
    expect(tokens["--we-blog-on-surface"]).toBe("#291334");
    expect(tokens["--we-blog-radius-card"]).toBe("1rem");
    expect(tokens["--we-blog-radius-button"]).toBe("1.9rem");

    const uraraHeader = createStub<"SiteHeader">("UraraHeader");
    const templateCard = createStub<"ArticleCard">("TemplateOverrideCard");

    const uraraTheme = createUraraCompatTheme(
      {
        id: "urara-cupcake",
        name: "Urara Cupcake",
        tokens: {
          primary: "#65c3c8",
          base100: "#faf7f5",
          roundedBox: "1rem",
        },
      },
      { SiteHeader: uraraHeader },
    );

    expect(uraraTheme.sourceFormat).toBe("urara");

    const registry = new WeBlogThemeRegistry(createBaseDefaultTheme()).register(
      uraraTheme,
    );
    const resolved = registry.resolve({
      siteThemeConfig: { activeThemeId: "urara-cupcake" },
      templateOverrides: {
        components: { ArticleCard: templateCard },
        tokens: { "--we-blog-radius-card": "2rem" },
      },
    });

    expect(resolved.activeThemeId).toBe("urara-cupcake");
    expect(resolved.sourceFormat).toBe("urara");
    expect(resolved.components.SiteHeader).toBe(uraraHeader);
    expect(resolved.resolvedSources.SiteHeader).toBe("theme");
    expect(resolved.components.ArticleCard).toBe(templateCard);
    expect(resolved.resolvedSources.ArticleCard).toBe("template");
    expect(resolved.resolvedSources.SiteFooter).toBe("default");
    expect(resolved.tokens["--we-blog-primary"]).toBe("#65c3c8");
    expect(resolved.tokens["--we-blog-radius-card"]).toBe("2rem");
    expect(resolved.resolvedTokenSources["--we-blog-radius-card"]).toBe(
      "template",
    );
  });

  test("[WB-04] convertUraraThemeTokens が CSS インジェクションを含む不正トークン値を除外する", () => {
    const tokens = convertUraraThemeTokens({
      id: "urara-untrusted",
      name: "Untrusted",
      tokens: {
        primary: "#65c3c8",
        secondary: "red; background: url(https://evil.example/a)",
        base100: "white } body { display: none",
        fontSans: '"Noto Sans JP", sans-serif',
      },
    });
    expect(tokens["--we-blog-primary"]).toBe("#65c3c8");
    expect(tokens["--we-blog-font-sans"]).toBe('"Noto Sans JP", sans-serif');
    expect(tokens["--we-blog-secondary"]).toBeUndefined();
    expect(tokens["--we-blog-surface"]).toBeUndefined();
  });
});
