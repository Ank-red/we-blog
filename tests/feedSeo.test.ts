import { describe, expect, test } from "bun:test";
import {
  buildSeoMeta,
  escapeXml,
  generateRssXml,
  resolveArticleUrl,
} from "../src/core/feedSeo.ts";
import type { WeBlogArticleEntry, WeBlogSiteMeta } from "../src/core/types.ts";

const SITE_META: WeBlogSiteMeta = {
  title: "ANKRED Blog & Notes",
  description: "開発メモと技術記事 <We-Blog>",
  siteUrl: "https://blog.example.com/",
  language: "ja",
  articleBasePath: "/posts",
  defaultImage: "/og-default.png",
  author: "ANKRED",
  twitterSite: "@_ankred",
};

const ARTICLES: WeBlogArticleEntry[] = [
  {
    id: "hello-xml",
    data: {
      title: 'RSS & SEO "テスト" <記事>',
      date: "2026-12-07",
      updatedAt: "2026-12-08",
      description: "XML エスケープ & OGP 確認",
      category: "開発",
      tags: ["RSS", "SEO"],
      cover: "/images/cover.png",
    },
    body: "本文テキストです。",
  },
  {
    id: "draft-post",
    data: {
      title: "非公開下書き",
      date: "2026-12-09",
      draft: true,
    },
    body: "RSS には含めない",
  },
  {
    id: "日本語スラグ",
    data: {
      title: "日本語 URL 記事",
      date: "2026-12-01",
    },
    body: "概要未設定なので **本文** から自動抜粋されます。",
  },
];

describe("we-blog: feedSeo", () => {
  test("escapeXml と resolveArticleUrl が特殊文字・日本語スラグを安全に扱う", () => {
    expect(escapeXml(`<a & "b" 'c'>`)).toBe(
      "&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;",
    );
    expect(resolveArticleUrl(SITE_META, "日本語スラグ")).toBe(
      "https://blog.example.com/posts/%E6%97%A5%E6%9C%AC%E8%AA%9E%E3%82%B9%E3%83%A9%E3%82%B0",
    );
  });

  test("generateRssXml が下書きを除外し XML エスケープ済み RSS 2.0 を生成する", () => {
    const xml = generateRssXml(SITE_META, ARTICLES);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    );
    expect(xml).toContain("<title>ANKRED Blog &amp; Notes</title>");
    expect(xml).toContain(
      "<description>開発メモと技術記事 &lt;We-Blog&gt;</description>",
    );
    expect(xml).toContain(
      "<title>RSS &amp; SEO &quot;テスト&quot; &lt;記事&gt;</title>",
    );
    expect(xml).toContain("<category>開発</category>");
    expect(xml).toContain("<category>RSS</category>");
    expect(xml).toContain("概要未設定なので 本文 から自動抜粋されます。");
    expect(xml).not.toContain("非公開下書き");
  });

  test("buildSeoMeta がサイトトップ用と記事用（BlogPosting JSON-LD）メタを生成する", () => {
    const homeSeo = buildSeoMeta(SITE_META);
    expect(homeSeo.ogType).toBe("website");
    expect(homeSeo.canonicalUrl).toBe("https://blog.example.com/");
    expect(homeSeo.ogImage).toBe("https://blog.example.com/og-default.png");
    expect(homeSeo.jsonLd["@type"]).toBe("WebSite");

    const articleSeo = buildSeoMeta(SITE_META, ARTICLES[0]);
    expect(articleSeo.title).toBe(
      'RSS & SEO "テスト" <記事> | ANKRED Blog & Notes',
    );
    expect(articleSeo.ogType).toBe("article");
    expect(articleSeo.canonicalUrl).toBe(
      "https://blog.example.com/posts/hello-xml",
    );
    expect(articleSeo.ogImage).toBe(
      "https://blog.example.com/images/cover.png",
    );
    expect(articleSeo.twitterSite).toBe("@_ankred");
    expect(articleSeo.publishedTime).toBe("2026-12-07T00:00:00.000Z");
    expect(articleSeo.modifiedTime).toBe("2026-12-08T00:00:00.000Z");
    expect(articleSeo.jsonLd["@type"]).toBe("BlogPosting");
    expect(articleSeo.jsonLd.headline).toBe('RSS & SEO "テスト" <記事>');
    expect(articleSeo.jsonLd.keywords).toBe("RSS, SEO");
  });
});
