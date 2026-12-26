/**
 * GitHub Contents API を介して記事・画像・サイトテーマ設定を管理するファサードクライアント
 */
import {
  deleteArticleOp,
  getArticleOp,
  listArticlesOp,
  publishArticleOp,
  verifyConnectionOp,
} from "./githubArticles.ts";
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
  sanitizeDirectoryPath,
  sanitizeSecretFromText,
  sanitizeSiteThemePath,
} from "./githubBase64.ts";
import {
  safeGetGlobalStorage,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from "./githubHttp.ts";
import type { FetchLike, KeyValueStorage } from "./githubHttp.ts";
import {
  DEFAULT_SITE_THEME_PATH,
  getSiteThemeConfigOp,
  MAX_IMAGE_UPLOAD_BYTES,
  saveSiteThemeConfigOp,
  uploadImageOp,
} from "./githubMedia.ts";
import { buildArticleMarkdown } from "./markdown.ts";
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
} from "./types.ts";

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
export const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";

/** テーマ設定保存用の既定ストレージキー */
export const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";

/** リポジトリ設定保存用の既定ストレージキー */
export const DEFAULT_REPO_STORAGE_KEY = "we_blog_repo";

/** ストレージモード（local / session）保存用の既定ストレージキー */
export const DEFAULT_STORAGE_MODE_KEY = "we_blog_storage_mode";

function resolveClientStorages(options?: {
  storage?: KeyValueStorage | null;
  sessionStorage?: KeyValueStorage | null;
}): {
  localStorageRef: KeyValueStorage | null;
  sessionStorageRef: KeyValueStorage | null;
} {
  const localStorageRef =
    options?.storage !== undefined
      ? options.storage
      : safeGetGlobalStorage("localStorage");
  let sessionStorageRef: KeyValueStorage | null;
  if (options?.sessionStorage !== undefined) {
    sessionStorageRef = options.sessionStorage;
  } else if (options?.storage !== undefined) {
    sessionStorageRef = null;
  } else {
    sessionStorageRef = safeGetGlobalStorage("sessionStorage");
  }
  return { localStorageRef, sessionStorageRef };
}

/**
 * GitHub Contents API を介して記事・画像を管理するサービスクラス
 */
export class WeBlogGithubClient {
  readonly storageKey: string;
  readonly themeStorageKey: string;
  readonly repoStorageKey: string;
  readonly storageModeKey: string;
  readonly defaultMediaDir?: string;
  readonly defaultMediaPublicPath?: string;
  private readonly localStorageRef: KeyValueStorage | null;
  private readonly sessionStorageRef: KeyValueStorage | null;

  constructor(options?: {
    storage?: KeyValueStorage | null;
    sessionStorage?: KeyValueStorage | null;
    storageKey?: string;
    themeStorageKey?: string;
    repoStorageKey?: string;
    storageModeKey?: string;
    mediaDir?: string;
    mediaPublicPath?: string;
  }) {
    this.storageKey = options?.storageKey ?? DEFAULT_PAT_STORAGE_KEY;
    this.themeStorageKey =
      options?.themeStorageKey ?? DEFAULT_THEME_STORAGE_KEY;
    this.repoStorageKey = options?.repoStorageKey ?? DEFAULT_REPO_STORAGE_KEY;
    this.storageModeKey = options?.storageModeKey ?? DEFAULT_STORAGE_MODE_KEY;
    this.defaultMediaDir = options?.mediaDir?.trim()
      ? sanitizeDirectoryPath(
          options.mediaDir,
          "public/images",
          "有効な mediaDir を指定してください",
        )
      : undefined;
    this.defaultMediaPublicPath = options?.mediaPublicPath?.trim()
      ? normalizeMediaPublicPath(options.mediaPublicPath)
      : undefined;

    const storages = resolveClientStorages(options);
    this.localStorageRef = storages.localStorageRef;
    this.sessionStorageRef = storages.sessionStorageRef;
  }

  /** トークン保存先モード（`local` / `session`）を読み込む */
  loadStorageMode(): WeBlogStorageMode {
    const raw = safeStorageGet(this.localStorageRef, this.storageModeKey);
    return raw === "session" ? "session" : "local";
  }

  /** トークン保存先モード（`local` / `session`）を保存する */
  saveStorageMode(mode: WeBlogStorageMode): void {
    const normalized: WeBlogStorageMode =
      mode === "session" ? "session" : "local";
    safeStorageSet(this.localStorageRef, this.storageModeKey, normalized);
  }

  /** 指定モード（省略時は現在設定）に応じたトークン用ストレージを返す */
  private resolveTokenStorage(
    mode?: WeBlogStorageMode,
  ): KeyValueStorage | null {
    const effective = mode ?? this.loadStorageMode();
    if (effective === "session") {
      return this.sessionStorageRef ?? this.localStorageRef;
    }
    return this.localStorageRef;
  }

  /** 保存済みの Fine-grained PAT を読み込む */
  loadToken(mode?: WeBlogStorageMode): string {
    const primary = this.resolveTokenStorage(mode);
    const saved = safeStorageGet(primary, this.storageKey);
    if (saved) return saved;
    if (mode === undefined && this.loadStorageMode() === "local") {
      return safeStorageGet(this.sessionStorageRef, this.storageKey) ?? "";
    }
    return "";
  }

  /** Fine-grained PAT を選択中ストレージへ保存し、別側ストレージの古い値を消去する */
  saveToken(token: string, mode?: WeBlogStorageMode): void {
    const trimmed = token.trim();
    if (!trimmed) {
      throw new Error("GitHub トークンが空です");
    }
    const targetMode = mode ?? this.loadStorageMode();
    if (mode) {
      this.saveStorageMode(targetMode);
    }
    const target = this.resolveTokenStorage(targetMode);
    const opposite =
      targetMode === "session" ? this.localStorageRef : this.sessionStorageRef;

    safeStorageSet(target, this.storageKey, trimmed);
    if (opposite && opposite !== target) {
      safeStorageRemove(opposite, this.storageKey);
    }
  }

  /** 保存済み PAT を全ストレージから削除する */
  clearToken(): void {
    safeStorageRemove(this.localStorageRef, this.storageKey);
    safeStorageRemove(this.sessionStorageRef, this.storageKey);
  }

  /** リポジトリ接続設定を読み込む */
  loadRepoConfig(fallback: WeBlogRepoConfig): WeBlogRepoConfig {
    const raw = safeStorageGet(this.localStorageRef, this.repoStorageKey);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<WeBlogRepoConfig>;
      const result: WeBlogRepoConfig = {
        owner:
          typeof parsed.owner === "string" && parsed.owner.trim()
            ? parsed.owner.trim()
            : fallback.owner,
        repo:
          typeof parsed.repo === "string" && parsed.repo.trim()
            ? parsed.repo.trim()
            : fallback.repo,
        branch:
          typeof parsed.branch === "string" && parsed.branch.trim()
            ? parsed.branch.trim()
            : fallback.branch,
        contentDir:
          typeof parsed.contentDir === "string" && parsed.contentDir.trim()
            ? parsed.contentDir.trim()
            : fallback.contentDir,
        mediaDir:
          typeof parsed.mediaDir === "string" && parsed.mediaDir.trim()
            ? parsed.mediaDir.trim()
            : fallback.mediaDir,
      };
      const mediaPublicPath =
        typeof parsed.mediaPublicPath === "string" &&
        parsed.mediaPublicPath.trim()
          ? parsed.mediaPublicPath.trim()
          : fallback.mediaPublicPath;
      if (mediaPublicPath) {
        result.mediaPublicPath = mediaPublicPath;
      }
      return result;
    } catch {
      return fallback;
    }
  }

  /** リポジトリ接続設定を永続化する */
  saveRepoConfig(config: WeBlogRepoConfig): void {
    const owner = config.owner.trim();
    const repo = config.repo.trim();
    const branch = config.branch?.trim() || "prime";
    if (owner && !isValidGitHubOwner(owner)) {
      throw new Error("有効な GitHub オーナー名（owner）を指定してください");
    }
    if (repo && !isValidGitHubRepo(repo)) {
      throw new Error("有効な GitHub リポジトリ名（repo）を指定してください");
    }
    if (!isValidGitBranchName(branch)) {
      throw new Error("有効なブランチ名（branch）を指定してください");
    }
    const contentDir = sanitizeDirectoryPath(
      config.contentDir?.trim() || "content/article",
      "content/article",
      "有効な記事ディレクトリ（contentDir）を指定してください",
    );
    const mediaDir = sanitizeDirectoryPath(
      config.mediaDir?.trim() || "public/images",
      "public/images",
      "有効なメディアディレクトリ（mediaDir）を指定してください",
    );

    const normalized: WeBlogRepoConfig = {
      owner,
      repo,
      branch,
      contentDir,
      mediaDir,
    };
    if (config.mediaPublicPath?.trim()) {
      normalized.mediaPublicPath = normalizeMediaPublicPath(
        config.mediaPublicPath,
      );
    }
    safeStorageSet(
      this.localStorageRef,
      this.repoStorageKey,
      JSON.stringify(normalized),
    );
  }

  /** 永続化されたリポジトリ接続設定を削除する */
  clearRepoConfig(): void {
    safeStorageRemove(this.localStorageRef, this.repoStorageKey);
  }

  /** 管理画面テーマ設定を読み込む（ブラウザローカル保存） */
  loadTheme(fallback: WeBlogCmsThemeConfig): WeBlogCmsThemeConfig {
    const raw = safeStorageGet(this.localStorageRef, this.themeStorageKey);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<WeBlogCmsThemeConfig>;
      return {
        mode:
          parsed.mode === "light" ||
          parsed.mode === "dark" ||
          parsed.mode === "auto"
            ? parsed.mode
            : fallback.mode,
        preset:
          parsed.preset === "custom" || parsed.preset === "beercss"
            ? parsed.preset
            : fallback.preset,
        primaryColor: parsed.primaryColor ?? fallback.primaryColor,
        customCss: parsed.customCss ?? fallback.customCss,
      };
    } catch {
      return fallback;
    }
  }

  /** 管理画面テーマ設定を保存する（ブラウザローカル保存） */
  saveTheme(theme: WeBlogCmsThemeConfig): void {
    safeStorageSet(
      this.localStorageRef,
      this.themeStorageKey,
      JSON.stringify(theme),
    );
  }

  private withDefaultRepoMedia(repoConfig: WeBlogRepoConfig): WeBlogRepoConfig {
    if (!this.defaultMediaDir && !this.defaultMediaPublicPath) {
      return repoConfig;
    }
    return {
      ...repoConfig,
      ...(repoConfig.mediaDir === undefined && this.defaultMediaDir
        ? { mediaDir: this.defaultMediaDir }
        : {}),
      ...(repoConfig.mediaPublicPath === undefined &&
      this.defaultMediaPublicPath
        ? { mediaPublicPath: this.defaultMediaPublicPath }
        : {}),
    };
  }

  /**
   * 対象リポジトリへの接続・認証および書き込み権限を確認する
   */
  verifyConnection(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogConnectionResult> {
    return verifyConnectionOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      fetchImpl,
    );
  }

  /**
   * 指定ディレクトリの Markdown 記事一覧を取得する
   */
  listArticles(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogListArticlesResult> {
    return listArticlesOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      fetchImpl,
    );
  }

  /**
   * 個別記事の本文・frontmatter・SHA を取得する
   */
  getArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    slugOrPath: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogGetArticleResult> {
    return getArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      slugOrPath,
      fetchImpl,
    );
  }

  /**
   * 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する
   */
  publishArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    input: WeBlogPublishInput,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogPublishResult> {
    return publishArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      input,
      fetchImpl,
    );
  }

  /**
   * 指定リポジトリの記事ファイルを削除する
   */
  deleteArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    pathOrSlug: string,
    options: { sha: string; message?: string; fetchImpl?: FetchLike },
  ): Promise<WeBlogDeleteResult> {
    return deleteArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      pathOrSlug,
      options,
    );
  }

  /**
   * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` へアップロードする
   */
  uploadImage(
    repoConfig: WeBlogRepoConfig,
    token: string,
    file: { fileName: string; bytes: Uint8Array },
    options?: WeBlogUploadImageOptions & { fetchImpl?: FetchLike },
  ): Promise<WeBlogUploadImageResult> {
    return uploadImageOp(repoConfig, token, file, {
      ...options,
      defaults: {
        mediaDir: this.defaultMediaDir,
        mediaPublicPath: this.defaultMediaPublicPath,
      },
    });
  }

  /**
   * リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する
   */
  getSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    path = DEFAULT_SITE_THEME_PATH,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogGetSiteThemeResult> {
    return getSiteThemeConfigOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      path,
      fetchImpl,
    );
  }

  /**
   * 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する
   */
  saveSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    config: WeBlogSiteThemeConfig,
    options?: WeBlogSaveSiteThemeOptions & { fetchImpl?: FetchLike },
  ): Promise<WeBlogSaveSiteThemeResult> {
    return saveSiteThemeConfigOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      config,
      options,
    );
  }
}
