
export { default as Dashboard } from './cms/Dashboard.svelte';

// we-blog/src/index.ts
import { getCollection } from "astro:content";

// 1. 記事一覧を取得する関数（一覧ページなど用）
export async function getArticleList() {
  const articles = await getCollection("article");
  // ※ここで日付順に並び替える処理などを共通化しておくとさらに便利になるよ
  return articles;
}

// 2. 記事のパスを生成する関数（個別記事の getStaticPaths 用）
export async function getArticlePaths() {
  const articles = await getArticleList();
  return articles.map((article: any) => ({
    params: { article: article.id },
    props: { article },
  }));
}