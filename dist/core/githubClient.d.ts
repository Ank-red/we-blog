import {
  buildArticleFilePath,
  buildAssetFilePath,
  buildMediaPublicPath,
  decodeBase64ToUtf8,
  encodeBytesToBase64,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  isValidGitBranchName,
  isValidGitHubOwner,
  isValidGitHubRepo,
  normalizeMediaPublicPath,
  sanitizeSecretFromText,
  sanitizeSiteThemePath,
} from "./githubBase64.js";
import type { FetchLike, KeyValueStorage } from "./githubHttp.js";
import {
  DEFAULT_SITE_THEME_PATH,
  MAX_IMAGE_UPLOAD_BYTES,
} from "./githubMedia.js";
import { buildArticleMarkdown } from "./markdown.js";
import type {
  WeBlogCmsThemeConfig,
  WeBlogConnectionResult,
  WeBlogDeleteResult,
  WeBlogGetArticleResult,
  WeBlogGetSiteThemeResult,
  WeBlogListArticlesResult,
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
  WeBlogSaveSiteThemeOptions,
  WeBlogSaveSiteThemeResult,
  WeBlogSiteThemeConfig,
  WeBlogStorageMode,
  WeBlogUploadImageOptions,
  WeBlogUploadImageResult,
} from "./types.js";
export {
  buildArticleFilePath,
  buildArticleMarkdown,
  buildAssetFilePath,
  buildMediaPublicPath,
  decodeBase64ToUtf8,
  DEFAULT_SITE_THEME_PATH,
  encodeBytesToBase64,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  isValidGitBranchName,
  isValidGitHubOwner,
  isValidGitHubRepo,
  MAX_IMAGE_UPLOAD_BYTES,
  normalizeMediaPublicPath,
  sanitizeSecretFromText,
  sanitizeSiteThemePath,
  type FetchLike,
  type KeyValueStorage,
};
/** PAT 保存用の既定ストレージキー */
export declare const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";
/** テーマ設定保存用の既定ストレージキー */
export declare const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";
/** リポジトリ設定保存用の既定ストレージキー */
export declare const DEFAULT_REPO_STORAGE_KEY = "we_blog_repo";
/** ストレージモード（local / session）保存用の既定ストレージキー */
export declare const DEFAULT_STORAGE_MODE_KEY = "we_blog_storage_mode";
/**
 * GitHub Contents API を介して記事・画像を管理するサービスクラス
 */
export declare class WeBlogGithubClient {
  readonly storageKey: string;
  readonly themeStorageKey: string;
  readonly repoStorageKey: string;
  readonly storageModeKey: string;
  readonly defaultMediaDir?: string;
  readonly defaultMediaPublicPath?: string;
  private readonly localStorageRef;
  private readonly sessionStorageRef;
  constructor(options?: {
    storage?: KeyValueStorage | null;
    sessionStorage?: KeyValueStorage | null;
    storageKey?: string;
    themeStorageKey?: string;
    repoStorageKey?: string;
    storageModeKey?: string;
    mediaDir?: string;
    mediaPublicPath?: string;
  });
  /** トークン保存先モード（`local` / `session`）を読み込む */
  loadStorageMode(): WeBlogStorageMode;
  /** トークン保存先モード（`local` / `session`）を保存する */
  saveStorageMode(mode: WeBlogStorageMode): void;
  /** 指定モード（省略時は現在設定）に応じたトークン用ストレージを返す */
  private resolveTokenStorage;
  /** 保存済みの Fine-grained PAT を読み込む */
  loadToken(mode?: WeBlogStorageMode): string;
  /** Fine-grained PAT を選択中ストレージへ保存し、別側ストレージの古い値を消去する */
  saveToken(token: string, mode?: WeBlogStorageMode): void;
  /** 保存済み PAT を全ストレージから削除する */
  clearToken(): void;
  /** リポジトリ接続設定を読み込む */
  loadRepoConfig(fallback: WeBlogRepoConfig): WeBlogRepoConfig;
  /** リポジトリ接続設定を永続化する */
  saveRepoConfig(config: WeBlogRepoConfig): void;
  /** 永続化されたリポジトリ接続設定を削除する */
  clearRepoConfig(): void;
  /** 管理画面テーマ設定を読み込む（ブラウザローカル保存） */
  loadTheme(fallback: WeBlogCmsThemeConfig): WeBlogCmsThemeConfig;
  /** 管理画面テーマ設定を保存する（ブラウザローカル保存） */
  saveTheme(theme: WeBlogCmsThemeConfig): void;
  private withDefaultRepoMedia;
  /**
   * 対象リポジトリへの接続・認証および書き込み権限を確認する
   */
  verifyConnection(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogConnectionResult>;
  /**
   * 指定ディレクトリの Markdown 記事一覧を取得する
   */
  listArticles(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogListArticlesResult>;
  /**
   * 個別記事の本文・frontmatter・SHA を取得する
   */
  getArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    slugOrPath: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogGetArticleResult>;
  /**
   * 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する
   */
  publishArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    input: WeBlogPublishInput,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogPublishResult>;
  /**
   * 指定リポジトリの記事ファイルを削除する
   */
  deleteArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    pathOrSlug: string,
    options: {
      sha: string;
      message?: string;
      fetchImpl?: FetchLike;
    },
  ): Promise<WeBlogDeleteResult>;
  /**
   * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` へアップロードする
   */
  uploadImage(
    repoConfig: WeBlogRepoConfig,
    token: string,
    file: {
      fileName: string;
      bytes: Uint8Array;
    },
    options?: WeBlogUploadImageOptions & {
      fetchImpl?: FetchLike;
    },
  ): Promise<WeBlogUploadImageResult>;
  /**
   * リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する
   */
  getSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    path?: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogGetSiteThemeResult>;
  /**
   * 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する
   */
  saveSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    config: WeBlogSiteThemeConfig,
    options?: WeBlogSaveSiteThemeOptions & {
      fetchImpl?: FetchLike;
    },
  ): Promise<WeBlogSaveSiteThemeResult>;
}
