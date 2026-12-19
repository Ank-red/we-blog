/**
 * Astro Content Collections（`astro:content`）専用の記事取得アダプタ
 */
import { getCollection } from "astro:content";
import {
  filterAndSortArticles,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
} from "./core/blogArticle.ts";
import type {
  WeBlogArticleEntry,
  WeBlogArticleListOptions,
} from "./core/types.ts";

/** 利用側 Astro の `getCollection` 第一引数型（`keyof DataEntryMap`）に整合するコレクション名型 */
export type WeBlogAstroCollectionName = Parameters<typeof getCollection>[0];

/** Astro Content Collections 取得用のオプション */
export interface WeBlogAstroCollectionOptions<
  TCollection extends WeBlogAstroCollectionName = WeBlogAstroCollectionName,
> extends WeBlogArticleListOptions {
  /** 取得対象のコレクション名（既定: `"article"`） */
  collection?: TCollection;
}

/**
 * 指定コレクション（既定: `article`）の記事一覧を日付降順で取得する（既定で下書きを除外）
 */
export async function getArticleList<
  TCollection extends WeBlogAstroCollectionName = WeBlogAstroCollectionName,
>(
  options?: WeBlogAstroCollectionOptions<TCollection>,
): Promise<WeBlogArticleEntry[]> {
  const rawCollection =
    typeof options?.collection === "string" ? options.collection.trim() : "";
  const collectionName = (rawCollection ||
    "article") as WeBlogAstroCollectionName;
  const articles = (await getCollection(
    collectionName,
  )) as WeBlogArticleEntry[];
  return filterAndSortArticles(articles, options);
}

/**
 * 個別記事ページの `getStaticPaths()` 用パラメータ配列を生成する
 */
export async function getArticlePaths<
  TCollection extends WeBlogAstroCollectionName = WeBlogAstroCollectionName,
>(
  options?: WeBlogAstroCollectionOptions<TCollection>,
): Promise<
  Array<{ params: { article: string }; props: { article: WeBlogArticleEntry } }>
> {
  const articles = await getArticleList(options);
  return articles.map((article) => ({
    params: { article: article.id },
    props: { article },
  }));
}

/**
 * タグ別記事一覧ページの `getStaticPaths()` 用パラメータ配列を生成する
 * （`options.includeDrafts` が `true` でない限り下書き記事・下書き限定タグは完全に除外される）
 */
export async function getTagPaths<
  TCollection extends WeBlogAstroCollectionName = WeBlogAstroCollectionName,
>(
  options?: WeBlogAstroCollectionOptions<TCollection>,
): Promise<
  Array<{
    params: { tag: string };
    props: { tag: string; articles: WeBlogArticleEntry[] };
  }>
> {
  const articles = await getArticleList(options);
  const tags = getAllTags(articles, options);
  return tags.map(({ tag }) => ({
    params: { tag },
    props: {
      tag,
      articles: getArticlesByTag(articles, tag, options),
    },
  }));
}

/**
 * カテゴリ別記事一覧ページの `getStaticPaths()` 用パラメータ配列を生成する
 * （`options.includeDrafts` が `true` でない限り下書き記事は完全に除外される）
 */
export async function getCategoryPaths<
  TCollection extends WeBlogAstroCollectionName = WeBlogAstroCollectionName,
>(
  options?: WeBlogAstroCollectionOptions<TCollection>,
): Promise<
  Array<{
    params: { category: string };
    props: { category: string; articles: WeBlogArticleEntry[] };
  }>
> {
  const articles = await getArticleList(options);
  const categories = getAllCategories(articles, options);
  return categories.map(({ category }) => ({
    params: { category },
    props: {
      category,
      articles: getArticlesByCategory(articles, category, options),
    },
  }));
}
