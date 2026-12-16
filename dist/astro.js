import { getCollection } from "astro:content";
import {
  filterAndSortArticles,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
} from "./core/blogArticle.js";
export async function getArticleList(options) {
  const rawCollection =
    typeof options?.collection === "string" ? options.collection.trim() : "";
  const collectionName = rawCollection || "article";
  const articles = await getCollection(collectionName);
  return filterAndSortArticles(articles, options);
}
export async function getArticlePaths(options) {
  const articles = await getArticleList(options);
  return articles.map((article) => ({
    params: { article: article.id },
    props: { article },
  }));
}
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
