import { getCollection } from "astro:content";
import {
  filterAndSortArticles,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
} from "./core/blogArticle.js";
/**
 * 指定コレクション（既定: `article`）の記事一覧を日付降順で取得する（既定で下書きを除外）
 */
export async function getArticleList(options) {
  const rawCollection =
    typeof options?.collection === "string" ? options.collection.trim() : "";
  const collectionName = rawCollection || "article";
  const articles = await getCollection(collectionName);
  return filterAndSortArticles(articles, options);
}
/**
 * 個別記事ページの `getStaticPaths()` 用パラメータ配列を生成する
 */
export async function getArticlePaths(options) {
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
export async function getTagPaths(options) {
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
export async function getCategoryPaths(options) {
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
