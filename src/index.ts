import { getCollection } from "astro:content";
import type { WeBlogArticleEntry } from "./core/types.ts";

export { default as Dashboard } from "./cms/Dashboard.svelte";
export {
  buildArticleFilePath,
  buildArticleMarkdown,
  DEFAULT_PAT_STORAGE_KEY,
  DEFAULT_THEME_STORAGE_KEY,
  encodeUtf8ToBase64,
  WeBlogGithubClient,
  type KeyValueStorage,
} from "./core/githubClient.ts";
export type {
  WeBlogArticleData,
  WeBlogArticleEntry,
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
  WeBlogThemeConfig,
  WeBlogThemeMode,
  WeBlogThemePreset,
} from "./core/types.ts";

function toTimestamp(value: string | Date | undefined): number {
  if (!value) return 0;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * `article` コレクションの全記事を日付降順で取得する
 */
export async function getArticleList(): Promise<WeBlogArticleEntry[]> {
  const articles = (await getCollection("article")) as WeBlogArticleEntry[];
  return [...articles].sort(
    (a, b) => toTimestamp(b.data.date) - toTimestamp(a.data.date),
  );
}

/**
 * 個別記事ページの `getStaticPaths()` 用パラメータ配列を生成する
 */
export async function getArticlePaths(): Promise<
  Array<{ params: { article: string }; props: { article: WeBlogArticleEntry } }>
> {
  const articles = await getArticleList();
  return articles.map((article) => ({
    params: { article: article.id },
    props: { article },
  }));
}
