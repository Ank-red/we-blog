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
export { buildArticleMarkdown };
/** 公開サイトテーマ JSON の既定リポジトリ内パス */
export declare const DEFAULT_SITE_THEME_PATH = "content/site-theme.json";
/** PAT 保存用の既定ストレージキー */
export declare const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";
/** テーマ設定保存用の既定ストレージキー */
export declare const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";
/** リポジトリ設定保存用の既定ストレージキー */
export declare const DEFAULT_REPO_STORAGE_KEY = "we_blog_repo";
/** ストレージモード（local / session）保存用の既定ストレージキー */
export declare const DEFAULT_STORAGE_MODE_KEY = "we_blog_storage_mode";
/** 画像アップロードの最大許容サイズ（10 MB） */
export declare const MAX_IMAGE_UPLOAD_BYTES: number;
/** fetch 互換の関数型（標準 fetch およびテスト用モック対応） */
export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;
/**
 * バイト列を Base64 文字列へエンコードする
 */
export declare function encodeBytesToBase64(bytes: Uint8Array): string;
/**
 * UTF-8 文字列（日本語を含む）を安全に Base64 エンコードする
 */
export declare function encodeUtf8ToBase64(text: string): string;
/**
 * Base64 文字列（改行・空白を含む GitHub API レスポンス対応）を UTF-8 文字列へデコードする
 */
export declare function decodeBase64ToUtf8(base64: string): string;
/**
 * リポジトリ内パスをスラッシュ区切りのセグメント単位で URL エンコードする
 */
export declare function encodeGitHubPath(path: string): string;
/**
 * エラーメッセージやログ出力から GitHub PAT・Bearer トークン等の秘密情報を `[REDACTED]` へ完全マスクする
 */
export declare function sanitizeSecretFromText(
  text: string,
  extraSecrets?: readonly string[],
): string;
/** GitHub オーナー名（ユーザー / Org）の厳格検証 */
export declare function isValidGitHubOwner(owner: string): boolean;
/** GitHub リポジトリ名の厳格検証（パストラバーサル `.` / `..` や制御文字を遮断） */
export declare function isValidGitHubRepo(repo: string): boolean;
/** Git ブランチ名の安全検証 */
export declare function isValidGitBranchName(branch: string): boolean;
/** 公開サイトテーマ設定パスの厳格検証（`.json` 拡張子必須・パストラバーサルおよび `.git`/`.github` 配下禁止） */
export declare function sanitizeSiteThemePath(rawPath: string): string;
/**
 * 記事スラグと格納ディレクトリからパストラバーサルを除外した安全な保存パスを構築する
 */
export declare function buildArticleFilePath(
  contentDir: string,
  slug: string,
): string;
/**
 * 画像ファイル名と格納ディレクトリから安全なアセット保存パスを構築する
 */
export declare function buildAssetFilePath(
  assetsDir: string,
  fileName: string,
): string;
/**
 * `mediaPublicPath` プレフィックスを正規化しパストラバーサル・危険スキームを拒否する
 */
export declare function normalizeMediaPublicPath(
  rawPublicPath: string,
  errorMessage?: string,
): string;
/**
 * アセットのリポジトリパスと `mediaPublicPath` から Markdown 埋め込み用パスを導出する
 */
export declare function buildMediaPublicPath(
  repoPath: string,
  mediaPublicPath?: string,
): string;
/** Storage 抽象（ブラウザ `localStorage` / `sessionStorage` およびテスト用モック対応） */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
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
  /** 共通の owner / repo / branch / token バリデーション */
  private validateCredentials;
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
   * 記事のスラグまたはフルパスをリポジトリ内パスへ解決する
   */
  private resolveArticlePath;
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
   * （新規作成時は既存ファイルの事前確認を行い、意図しない上書きを防止する）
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
    sha: string,
    message?: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogDeleteResult>;
  /**
   * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` / `assetsDir` へアップロードする
   */
  uploadImage(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fileName: string,
    bytes: Uint8Array,
    assetsDirOrOptions?: string | WeBlogUploadImageOptions,
    message?: string,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogUploadImageResult>;
  /**
   * リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する
   * （404 の場合は未作成状態として既定値を返す）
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
    options?: WeBlogSaveSiteThemeOptions,
    fetchImpl?: FetchLike,
  ): Promise<WeBlogSaveSiteThemeResult>;
}
