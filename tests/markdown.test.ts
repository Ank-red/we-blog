import { describe, expect, test } from "bun:test";
import {
  buildArticleMarkdown,
  escapeYamlString,
  estimateReadingTimeMinutes,
  extractExcerpt,
  extractExtraFrontmatter,
  insertMarkdownAtCursor,
  parseArticleMarkdown,
  renderSafeMarkdownPreview,
  sanitizeArticleHtml,
  sanitizeHrefUrl,
  sanitizeImageUrl,
  sanitizePreviewUrl,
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

  test("未知 frontmatter フィールド（スカラー・配列・ネストオブジェクト）を非破壊で往復できる", () => {
    const raw = [
      "---",
      'title: "カスタムメタ付き記事"',
      'date: "2026-12-07"',
      "tags: [Astro, Custom]",
      "draft: false",
      'subtitle: "副題テキスト"',
      "order: 42",
      "rating: 4.5",
      "toc: true",
      "deprecatedNote: null",
      "flags:",
      '  - "featured"',
      '  - "pinned"',
      "seo:",
      '  canonical: "https://example.com/custom#top"',
      "  noindex: true",
      "  priority: 0.8",
      "links:",
      '  - label: "公式"',
      '    url: "https://example.com"',
      "---",
      "",
      "本文です。",
    ].join("\n");

    const parsed = parseArticleMarkdown(raw);
    const extra = extractExtraFrontmatter(parsed.data);

    expect(extra).toEqual({
      subtitle: "副題テキスト",
      order: 42,
      rating: 4.5,
      toc: true,
      deprecatedNote: null,
      flags: ["featured", "pinned"],
      seo: {
        canonical: "https://example.com/custom#top",
        noindex: true,
        priority: 0.8,
      },
      links: [
        {
          label: "公式",
          url: "https://example.com",
        },
      ],
    });

    const rebuilt = buildArticleMarkdown({
      slug: "custom-meta",
      title: "更新後のタイトル",
      date: String(parsed.data.date),
      tags: parsed.data.tags,
      draft: parsed.data.draft,
      extraFrontmatter: extra,
      body: parsed.body,
    });

    const reparsed = parseArticleMarkdown(rebuilt);
    expect(reparsed.data.title).toBe("更新後のタイトル");
    expect(reparsed.data.tags).toEqual(["Astro", "Custom"]);
    expect(extractExtraFrontmatter(reparsed.data)).toEqual(extra);
    expect(reparsed.body).toBe("本文です。\n");
  });

  test("sanitizePreviewUrl と renderSafeMarkdownPreview がプロトコル相対 URL・危険スキーム・生 HTML を遮断する", () => {
    // 危険なプロトコル相対・制御文字・禁止スキームはすべて null
    expect(sanitizePreviewUrl("//evil.com/payload.js")).toBeNull();
    expect(sanitizePreviewUrl("/ /evil.com")).toBeNull();
    expect(sanitizePreviewUrl("/\nevil.com")).toBeNull();
    expect(sanitizePreviewUrl("/\\evil.com")).toBeNull();
    expect(sanitizePreviewUrl("\\evil.com")).toBeNull();
    expect(sanitizePreviewUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizePreviewUrl("JaVaScRiPt:alert(1)")).toBeNull();
    expect(sanitizePreviewUrl("java\tscript:alert(1)")).toBeNull();
    expect(sanitizePreviewUrl("vbscript:msgbox(1)")).toBeNull();
    expect(
      sanitizePreviewUrl("data:text/html,<script>alert(1)</script>"),
    ).toBeNull();
    expect(
      sanitizePreviewUrl("data:image/svg+xml,<svg onload=alert(1)>"),
    ).toBeNull();
    expect(sanitizePreviewUrl("data:image/png;base64,iVBORw0KGgo=")).toBeNull();

    // 安全な URL・相対パスのみ許可
    expect(sanitizePreviewUrl("/images/pic.png")).toBe("/images/pic.png");
    expect(sanitizePreviewUrl("./local.png")).toBe("./local.png");
    expect(sanitizePreviewUrl("../up.png")).toBe("../up.png");
    expect(sanitizePreviewUrl("#heading")).toBe("#heading");
    expect(sanitizePreviewUrl("https://example.com/a?x=1")).toBe(
      "https://example.com/a?x=1",
    );
    expect(sanitizePreviewUrl("mailto:user@example.com")).toBe(
      "mailto:user@example.com",
    );

    const xssMarkdown = [
      "[プロトコル相対](//evil.com/phish)",
      "![プロトコル相対画像](//evil.com/tracker.png)",
      "[VBS](vbscript:msgbox(1))",
      "[DataHTML](data:text/html,<script>alert(1)</script>)",
      "![SVG](data:image/svg+xml,<svg/onload=alert(1)>)",
      '<svg onload="alert(1)"><iframe src="https://blocked.example"></iframe>',
    ].join("\n\n");

    const safeHtml = renderSafeMarkdownPreview(xssMarkdown);
    expect(safeHtml).not.toContain("//evil.com");
    expect(safeHtml).not.toContain("vbscript:");
    expect(safeHtml).not.toContain("data:");
    expect(safeHtml).not.toContain("<svg");
    expect(safeHtml).not.toContain("<iframe");
    expect(safeHtml).toContain("プロトコル相対");
    expect(safeHtml).toContain("&lt;svg onload=&quot;alert(1)&quot;&gt;");

    // ローカル添付プレビューマップは安全なラスター画像のみ許可し SVG は遮断
    const withLocal = renderSafeMarkdownPreview(
      "![ok](/__we-blog-draft-image__/1/a.png)\n\n![ng](/__we-blog-draft-image__/2/b.svg)",
      {
        localAssetUrls: {
          "/__we-blog-draft-image__/1/a.png":
            "data:image/png;base64,iVBORw0KGgo=",
          "/__we-blog-draft-image__/2/b.svg":
            "data:image/svg+xml;base64,PHN2Zz4=",
        },
      },
    );
    expect(withLocal).toContain(
      '<img src="data:image/png;base64,iVBORw0KGgo=" alt="ok" loading="lazy">',
    );
    expect(withLocal).not.toContain("data:image/svg+xml");
  });

  test("insertMarkdownAtCursor が指定位置へ挿入・置換と改行整形を行える", () => {
    const mid = insertMarkdownAtCursor("HelloWorld", " ", {
      selectionStart: 5,
      selectionEnd: 5,
    });
    expect(mid).toEqual({ body: "Hello World", cursor: 6 });

    const replaced = insertMarkdownAtCursor("Hello Old World", "New", {
      selectionStart: 6,
      selectionEnd: 9,
    });
    expect(replaced).toEqual({ body: "Hello New World", cursor: 9 });

    const block = insertMarkdownAtCursor("見出し\n本文", "![alt](/img/a.png)", {
      selectionStart: 3,
      selectionEnd: 3,
      ensureNewlines: true,
    });
    expect(block.body).toBe("見出し\n\n![alt](/img/a.png)\n\n本文");
  });

  test("[WB-03] sanitizeHrefUrl / sanitizeImageUrl / sanitizeArticleHtml が危険スキーム・タグ・イベント属性を完全無害化する", () => {
    expect(sanitizeHrefUrl("https://example.com/a")).toBe(
      "https://example.com/a",
    );
    expect(
      sanitizeHrefUrl("mailto:test@example.com", { allowMailto: true }),
    ).toBe("mailto:test@example.com");
    expect(sanitizeHrefUrl("mailto:test@example.com")).toBeNull();
    expect(sanitizeImageUrl("mailto:test@example.com")).toBeNull();
    expect(sanitizeImageUrl("#section")).toBeNull();
    expect(sanitizeImageUrl("/images/cover.webp")).toBe("/images/cover.webp");
    expect(sanitizeImageUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeImageUrl("//evil.example/a.png")).toBeNull();

    const dirtyHtml = [
      '<h2 id="sec1" onclick="alert(1)">見出し</h2>',
      '<p style="background:url(https://evil.example/a)">安全テキスト</p>',
      '<script>alert("xss")</script>',
      "<style>body { display: none; }</style>",
      '<iframe src="https://evil.example/frame"></iframe>',
      '<svg onload="alert(1)"><circle /></svg>',
      '<a href="&#106;avascript:alert(1)">エンティティ攻撃</a>',
      '<a href="vbscript:msgbox(1)">VBS</a>',
      '<a href="//evil.example/phish">プロトコル相対</a>',
      '<a href="https://example.com/safe" target="_blank">安全リンク</a>',
      '<img src="javascript:alert(1)" onerror="alert(2)" alt="bad">',
      '<img src="/images/ok.png" alt="ok" onerror="alert(3)" loading="lazy">',
    ].join("\n");

    const clean = sanitizeArticleHtml(dirtyHtml);
    expect(clean).toContain('<h2 id="sec1">見出し</h2>');
    expect(clean).toContain("<p>安全テキスト</p>");
    expect(clean).toContain(
      '<a href="https://example.com/safe" target="_blank" rel="noopener noreferrer">安全リンク</a>',
    );
    expect(clean).toContain(
      '<img src="/images/ok.png" alt="ok" loading="lazy">',
    );
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<style");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("<svg");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("style=");
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("vbscript:");
    expect(clean).not.toContain("evil.example");
  });

  test("[WB-08] renderSafeMarkdownPreview が URL 内アンダースコアや強調文字を破壊せずラベル強調を維持する", () => {
    const md = [
      "[仕様書](https://example.com/a_b_c)",
      "[二重](https://example.com/a__b__c)",
      "[**太字リンク**と`code`](https://example.com/foo_bar_baz?x=a*b*c)",
      "![サムネイル](/images/my_photo__01.png)",
      "通常の _斜体_ と識別子 foo_bar_baz は共存する",
    ].join("\n\n");

    const html = renderSafeMarkdownPreview(md);
    expect(html).toContain(
      '<a href="https://example.com/a_b_c" target="_blank" rel="noopener noreferrer">仕様書</a>',
    );
    expect(html).toContain(
      '<a href="https://example.com/a__b__c" target="_blank" rel="noopener noreferrer">二重</a>',
    );
    expect(html).toContain(
      '<a href="https://example.com/foo_bar_baz?x=a*b*c" target="_blank" rel="noopener noreferrer"><strong>太字リンク</strong>と<code>code</code></a>',
    );
    expect(html).toContain(
      '<img src="/images/my_photo__01.png" alt="サムネイル" loading="lazy">',
    );
    expect(html).toContain(
      "通常の <em>斜体</em> と識別子 foo_bar_baz は共存する",
    );
  });

  test("[WB-09] フロントマター終端は 0 列 --- のみ認識し空スカラーは空文字、本文先頭 --- は二重剥離されない", () => {
    const raw = [
      "---",
      'title: "ブロックスカラー検証"',
      "note:",
      "tags:",
      "summary: |-",
      "  1行目",
      "  ---",
      "  2行目",
      "---",
      "",
      "本文です。",
    ].join("\n");

    const parsed = parseArticleMarkdown(raw);
    expect(parsed.data.title).toBe("ブロックスカラー検証");
    expect(parsed.data["note"]).toBe("");
    expect(parsed.data.tags).toEqual([]);
    expect(parsed.data["summary"]).toBe("1行目\n---\n2行目");
    expect(parsed.body).toBe("本文です。");

    // 既に frontmatter 除去済みの本文が水平線 `---` で始まっても最初の段落が消えない
    const bodyStartingWithHr = [
      "---",
      "",
      "最初の重要な段落です。",
      "",
      "---",
      "",
      "2番目の段落です。",
    ].join("\n");
    expect(extractExcerpt(bodyStartingWithHr, 200)).toBe(
      "最初の重要な段落です。 2番目の段落です。",
    );
    expect(estimateReadingTimeMinutes(bodyStartingWithHr)).toBe(1);
  });
});
