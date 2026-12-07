import { describe, expect, test } from "bun:test";
import {
  buildArticleMarkdown,
  escapeYamlString,
  estimateReadingTimeMinutes,
  extractExcerpt,
  parseArticleMarkdown,
  renderSafeMarkdownPreview,
  unescapeYamlString,
} from "../src/core/markdown.ts";

describe("we-blog: markdown & frontmatter core", () => {
  test("YAML 文字列のエスケープとアンエスケープが往復一致する", () => {
    const raw = 'パス C:\\docs\\"quote"\n2行目\tタブ';
    const escaped = escapeYamlString(raw);
    expect(escaped).toBe('パス C:\\\\docs\\\\\\"quote\\"\\n2行目\\tタブ');
    expect(unescapeYamlString(escaped)).toBe(raw);
  });

  test("拡張 frontmatter を含む記事を双方向変換できる", () => {
    const markdown = buildArticleMarkdown({
      slug: "hello-world",
      title: 'テスト "記事" \\ タイトル',
      date: "2026-12-07",
      updatedAt: "2026-12-08",
      description: "概要1行目\n概要2行目",
      category: "開発メモ",
      tags: ["Astro", "Svelte 5", "Astro", "  "],
      draft: true,
      cover: "/images/cover.png",
      author: "ANKRED",
      body: "# 見出し\n\n本文テキストです。",
    });

    const parsed = parseArticleMarkdown(markdown);
    expect(parsed.data.title).toBe('テスト "記事" \\ タイトル');
    expect(parsed.data.date).toBe("2026-12-07");
    expect(parsed.data.updatedAt).toBe("2026-12-08");
    expect(parsed.data.description).toBe("概要1行目\n概要2行目");
    expect(parsed.data.category).toBe("開発メモ");
    expect(parsed.data.tags).toEqual(["Astro", "Svelte 5"]);
    expect(parsed.data.draft).toBe(true);
    expect(parsed.data.cover).toBe("/images/cover.png");
    expect(parsed.data.author).toBe("ANKRED");
    expect(parsed.body).toBe("# 見出し\n\n本文テキストです。\n");
  });

  test("フロースタイル配列やシングルクォートの frontmatter も正しくパースできる", () => {
    const raw = [
      "---",
      "title: 'It''s a test'",
      'date: "2026-12-07"',
      'tags: ["Astro", "UI, UX", Svelte]',
      "draft: false",
      "---",
      "",
      "本文のみ",
    ].join("\n");

    const parsed = parseArticleMarkdown(raw);
    expect(parsed.data.title).toBe("It's a test");
    expect(parsed.data.tags).toEqual(["Astro", "UI, UX", "Svelte"]);
    expect(parsed.data.draft).toBe(false);
    expect(parsed.body).toBe("本文のみ");
  });

  test("frontmatter が存在しない Markdown も本文として扱う", () => {
    const parsed = parseArticleMarkdown("プレーンな本文");
    expect(parsed.data).toEqual({});
    expect(parsed.body).toBe("プレーンな本文");
  });

  test("extractExcerpt が Markdown 記法を除去し指定長で抜粋する", () => {
    const raw = [
      "---",
      'title: "記事"',
      'date: "2026-12-07"',
      "---",
      "",
      "# 見出しタイトル",
      "",
      "これは **強調** と [リンク](https://example.com) を含む本文です。",
      "![画像](/img/a.png)",
      "```ts",
      "const hidden = 1;",
      "```",
    ].join("\n");

    const full = extractExcerpt(raw, 200);
    expect(full).toBe("見出しタイトル これは 強調 と リンク を含む本文です。");

    const truncated = extractExcerpt(raw, 12);
    expect(truncated).toBe("見出しタイトル これは…");
  });

  test("estimateReadingTimeMinutes が日本語・英語混在本文の読了時間を算出する", () => {
    expect(estimateReadingTimeMinutes("")).toBe(0);
    expect(estimateReadingTimeMinutes("短い文章")).toBe(1);

    const longJapanese = "あ".repeat(1200);
    expect(estimateReadingTimeMinutes(longJapanese)).toBe(3);

    const longEnglish = Array.from({ length: 450 }, () => "word").join(" ");
    expect(estimateReadingTimeMinutes(longEnglish)).toBe(3);
  });

  test("renderSafeMarkdownPreview が主要 Markdown を変換しつつ XSS を無害化する", () => {
    const md = [
      "# タイトル",
      "",
      "通常テキスト **太字** *斜体* `const x = <1>`",
      "",
      "[安全なリンク](https://example.com) / [危険なリンク](javascript:alert(1))",
      "",
      "![説明](/images/pic.png) ![危険](javascript:evil())",
      "",
      '<script>alert("xss")</script><img src=x onerror=alert(1)>',
      "",
      "> 引用テキスト",
      "",
      "- 項目1",
      "- 項目2",
      "",
      "```ts",
      "const tag = '<script>';",
      "```",
    ].join("\n");

    const html = renderSafeMarkdownPreview(md);
    expect(html).toContain("<h1>タイトル</h1>");
    expect(html).toContain("<strong>太字</strong>");
    expect(html).toContain("<em>斜体</em>");
    expect(html).toContain("<code>const x = &lt;1&gt;</code>");
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">安全なリンク</a>',
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;",
    );
    expect(html).toContain("/ 危険なリンク</p>");
    expect(html).toContain(
      '<img src="/images/pic.png" alt="説明" loading="lazy"> 危険</p>',
    );
    expect(html).toContain("<blockquote><p>引用テキスト</p></blockquote>");
    expect(html).toContain("<ul><li>項目1</li><li>項目2</li></ul>");
    expect(html).toContain(
      "<pre><code>const tag = &#39;&lt;script&gt;&#39;;</code></pre>",
    );
  });
});
