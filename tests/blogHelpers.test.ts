import { describe, expect, test } from "bun:test";
import {
  buildSearchIndex,
  filterAndSortArticles,
  getAdjacentArticles,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
  getRelatedArticles,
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
});
