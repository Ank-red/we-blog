import { describe, expect, test } from "bun:test";
import {
  buildPaginationItems,
  buildSearchIndex,
  filterAndSortArticles,
  getAdjacentArticles,
  getAdjacentPosts,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
  getRelatedArticles,
  isDraftArticle,
  paginateArticles,
  searchArticles,
} from "../src/core/blogHelpers.ts";
import type { WeBlogArticleEntry } from "../src/core/types.ts";

const SAMPLE_ARTICLES: WeBlogArticleEntry[] = [
  {
    id: "astro-intro",
    data: {
      title: "Astro 入門ガイド",
      date: "2026-12-01",
      description: "Astro で静的サイトを構築する手順",
      category: "フロントエンド",
      tags: ["Astro", "TypeScript"],
      draft: false,
    },
    body: "Astro を使って高速な静的ブログを作成します。",
  },
  {
    id: "svelte-runes",
    data: {
      title: "Svelte 5 Runes 実践",
      date: "2026-12-05",
      category: "フロントエンド",
      tags: ["Svelte", "TypeScript"],
    },
    body: "Svelte 5 の $state と $derived で状態管理を整理します。",
  },
  {
    id: "we-blog-release",
    data: {
      title: "We-Blog リリースノート",
      date: "2026-12-07",
      category: "お知らせ",
      tags: ["Astro", "Svelte"],
    },
    body: "軽量ブラウザ CMS を搭載した We-Blog を公開しました。",
  },
  {
    id: "secret-draft",
    data: {
      title: "執筆中の下書き",
      date: "2026-12-10",
      category: "フロントエンド",
      tags: ["Astro", "下書き専用タグ"],
      draft: true,
    },
    body: "まだ公開していない記事本文です。",
  },
];

describe("we-blog: blogHelpers", () => {
  test("既定で下書きを除外し日付降順でソートする", () => {
    const published = filterAndSortArticles(SAMPLE_ARTICLES);
    expect(published.map((a) => a.id)).toEqual([
      "we-blog-release",
      "svelte-runes",
      "astro-intro",
    ]);

    const withDrafts = filterAndSortArticles(SAMPLE_ARTICLES, {
      includeDrafts: true,
    });
    expect(withDrafts.map((a) => a.id)).toEqual([
      "secret-draft",
      "we-blog-release",
      "svelte-runes",
      "astro-intro",
    ]);
  });

  test("タグとカテゴリの集計・抽出が下書き除外と連動する", () => {
    const tags = getAllTags(SAMPLE_ARTICLES);
    expect(tags).toEqual([
      { tag: "Astro", count: 2 },
      { tag: "Svelte", count: 2 },
      { tag: "TypeScript", count: 2 },
    ]);

    expect(getArticlesByTag(SAMPLE_ARTICLES, "Astro").map((a) => a.id)).toEqual(
      ["we-blog-release", "astro-intro"],
    );

    const categories = getAllCategories(SAMPLE_ARTICLES);
    expect(categories).toEqual([
      { category: "フロントエンド", count: 2 },
      { category: "お知らせ", count: 1 },
    ]);

    expect(
      getArticlesByCategory(SAMPLE_ARTICLES, "フロントエンド").map((a) => a.id),
    ).toEqual(["svelte-runes", "astro-intro"]);
  });

  test("ページネーションの境界値と前後フラグを正しく計算する", () => {
    const published = filterAndSortArticles(SAMPLE_ARTICLES);

    const p1 = paginateArticles(published, 2, 1);
    expect(p1.items.map((a) => a.id)).toEqual([
      "we-blog-release",
      "svelte-runes",
    ]);
    expect(p1.page).toBe(1);
    expect(p1.totalPages).toBe(2);
    expect(p1.hasPrev).toBe(false);
    expect(p1.hasNext).toBe(true);

    const p2 = paginateArticles(published, 2, 99);
    expect(p2.page).toBe(2);
    expect(p2.items.map((a) => a.id)).toEqual(["astro-intro"]);
    expect(p2.hasPrev).toBe(true);
    expect(p2.hasNext).toBe(false);

    const empty = paginateArticles([], 5, 1);
    expect(empty.totalPages).toBe(1);
    expect(empty.items).toEqual([]);
  });

  test("前後記事と関連記事を正しく解決する", () => {
    const middle = getAdjacentArticles(SAMPLE_ARTICLES, "svelte-runes");
    expect(middle.next?.id).toBe("we-blog-release");
    expect(middle.prev?.id).toBe("astro-intro");

    const latest = getAdjacentArticles(SAMPLE_ARTICLES, "we-blog-release");
    expect(latest.next).toBeNull();
    expect(latest.prev?.id).toBe("svelte-runes");

    const missing = getAdjacentArticles(SAMPLE_ARTICLES, "not-found");
    expect(missing).toEqual({ prev: null, next: null });

    const related = getRelatedArticles(SAMPLE_ARTICLES, "astro-intro", 2);
    // svelte-runes: 同一カテゴリ(+3) + TypeScript(+2) = 5
    // we-blog-release: Astro(+2) = 2
    expect(related.map((a) => a.id)).toEqual([
      "svelte-runes",
      "we-blog-release",
    ]);
  });

  test("検索インデックスの構築と AND 検索・タグ絞り込みが機能する", () => {
    const index = buildSearchIndex(SAMPLE_ARTICLES);
    expect(index.length).toBe(3);

    const hitByText = searchArticles(index, "svelte 状態管理");
    expect(hitByText.map((item) => item.id)).toEqual(["svelte-runes"]);

    const hitByTag = searchArticles(index, "astro", "Svelte");
    expect(hitByTag.map((item) => item.id)).toEqual(["we-blog-release"]);

    const noHit = searchArticles(index, "存在しないキーワード");
    expect(noHit).toEqual([]);
  });

  test("getAdjacentPosts と isDraftArticle が下書き・Urara 非公開フラグを除外して前後記事・タグ集計を整合する", () => {
    const mixedArticles: WeBlogArticleEntry[] = [
      ...SAMPLE_ARTICLES,
      {
        id: "middle-draft",
        data: {
          title: "中間の下書き",
          date: "2026-12-06",
          tags: ["Astro", "中間限定タグ"],
          draft: true,
        },
        body: "公開されない中間記事",
      },
      {
        id: "urara-hidden",
        data: {
          title: "Urara 非公開",
          date: "2026-12-04",
          tags: ["HiddenOnly"],
          flags: ["unlisted"],
        },
        body: "非公開",
      },
      {
        id: "urara-explicit-public",
        data: {
          title: "Urara 明示公開",
          date: "2026-12-02",
          tags: ["PublicTag"],
          draft: false,
          flags: ["unlisted"],
        },
        body: "draft:false が明示されているため公開",
      },
    ];

    expect(isDraftArticle(mixedArticles[3]!)).toBe(true);
    expect(isDraftArticle(mixedArticles[5]!)).toBe(true);
    expect(isDraftArticle(mixedArticles[6]!)).toBe(false);

    // タグ一覧から下書き専用タグが完全除外される
    const tags = getAllTags(mixedArticles);
    expect(tags.some((t) => t.tag === "下書き専用タグ")).toBe(false);
    expect(tags.some((t) => t.tag === "中間限定タグ")).toBe(false);
    expect(tags.some((t) => t.tag === "HiddenOnly")).toBe(false);
    expect(tags.find((t) => t.tag === "PublicTag")?.count).toBe(1);
    expect(tags.find((t) => t.tag === "Astro")?.count).toBe(2);

    expect(getArticlesByTag(mixedArticles, "中間限定タグ")).toEqual([]);

    // 下書きを挟んだ公開記事同士が getAdjacentPosts で正しく接続される
    const adj = getAdjacentPosts(mixedArticles, "svelte-runes");
    expect(adj.next?.id).toBe("we-blog-release");
    expect(adj.prev?.id).toBe("urara-explicit-public");

    // 対象が下書きの場合は公開モードで前後 null を返す
    expect(getAdjacentPosts(mixedArticles, "middle-draft")).toEqual({
      prev: null,
      next: null,
    });

    // includeDrafts: true を明示した場合はすべて含まれる
    const adjWithDrafts = getAdjacentPosts(mixedArticles, "middle-draft", {
      includeDrafts: true,
    });
    expect(adjWithDrafts.next?.id).toBe("we-blog-release");
    expect(adjWithDrafts.prev?.id).toBe("svelte-runes");
  });

  test("[WB-14] buildPaginationItems が少数ページは全表示し大量ページでは省略記号を生成する", () => {
    expect(buildPaginationItems(2, 5)).toEqual([
      { type: "page", page: 1 },
      { type: "page", page: 2 },
      { type: "page", page: 3 },
      { type: "page", page: 4 },
      { type: "page", page: 5 },
    ]);

    expect(buildPaginationItems(1, 20)).toEqual([
      { type: "page", page: 1 },
      { type: "page", page: 2 },
      { type: "page", page: 3 },
      { type: "page", page: 4 },
      { type: "page", page: 5 },
      { type: "ellipsis", id: "right" },
      { type: "page", page: 20 },
    ]);

    expect(buildPaginationItems(10, 20)).toEqual([
      { type: "page", page: 1 },
      { type: "ellipsis", id: "left" },
      { type: "page", page: 9 },
      { type: "page", page: 10 },
      { type: "page", page: 11 },
      { type: "ellipsis", id: "right" },
      { type: "page", page: 20 },
    ]);

    expect(buildPaginationItems(20, 20)).toEqual([
      { type: "page", page: 1 },
      { type: "ellipsis", id: "left" },
      { type: "page", page: 16 },
      { type: "page", page: 17 },
      { type: "page", page: 18 },
      { type: "page", page: 19 },
      { type: "page", page: 20 },
    ]);
  });
});
