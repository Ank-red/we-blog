import { type FetchLike } from "./githubHttp.js";
import type {
  WeBlogConnectionResult,
  WeBlogDeleteResult,
  WeBlogGetArticleResult,
  WeBlogListArticlesResult,
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
} from "./types.js";
/**
 * 記事のスラグまたはフルパスをリポジトリ内パスへ解決する
 */
export declare function resolveArticlePath(
  repoConfig: WeBlogRepoConfig,
  slugOrPath: string,
): string;
/**
 * 対象リポジトリへの接続・認証および書き込み権限を確認する
 */
export declare function verifyConnectionOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  fetchImpl?: FetchLike,
): Promise<WeBlogConnectionResult>;
/**
 * 指定ディレクトリの Markdown 記事一覧を取得する
 */
export declare function listArticlesOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  fetchImpl?: FetchLike,
): Promise<WeBlogListArticlesResult>;
/**
 * 個別記事の本文・frontmatter・SHA を取得する
 */
export declare function getArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  slugOrPath: string,
  fetchImpl?: FetchLike,
): Promise<WeBlogGetArticleResult>;
/**
 * 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する
 * （新規作成時は既存ファイルの事前確認を行い、意図しない上書きを防止する）
 */
export declare function publishArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  input: WeBlogPublishInput,
  fetchImpl?: FetchLike,
): Promise<WeBlogPublishResult>;
/**
 * 指定リポジトリの記事ファイルを削除する
 */
export declare function deleteArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  pathOrSlug: string,
  sha: string,
  message?: string,
  fetchImpl?: FetchLike,
): Promise<WeBlogDeleteResult>;
