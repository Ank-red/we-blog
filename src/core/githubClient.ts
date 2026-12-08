import { buildArticleMarkdown, parseArticleMarkdown } from "./markdown.ts";
import {
  createDefaultSiteThemeConfig,
  normalizeSiteThemeConfig,
} from "./themeEngine.ts";
import type {
  WeBlogCmsArticleSummary,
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

export { buildArticleMarkdown };

/** 公開サイトテーマ JSON の既定リポジトリ内パス */
export const DEFAULT_SITE_THEME_PATH = "content/site-theme.json";

/** PAT 保存用の既定ストレージキー */
export const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";

/** テーマ設定保存用の既定ストレージキー */
export const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";

/** リポジトリ設定保存用の既定ストレージキー */
export const DEFAULT_REPO_STORAGE_KEY = "we_blog_repo";

/** ストレージモード（local / session）保存用の既定ストレージキー */
export const DEFAULT_STORAGE_MODE_KEY = "we_blog_storage_mode";

/** 画像アップロードの最大許容サイズ（10 MB） */
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024;

/** fetch 互換の関数型（標準 fetch およびテスト用モック対応） */
export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

/**
 * バイト列を Base64 文字列へエンコードする
 */
export function encodeBytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (const byte of chunk) {
      binary += String.fromCharCode(byte);
    }
  }
  return btoa(binary);
}

/**
 * UTF-8 文字列（日本語を含む）を安全に Base64 エンコードする
 */
export function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return encodeBytesToBase64(bytes);
}

/**
 * Base64 文字列（改行・空白を含む GitHub API レスポンス対応）を UTF-8 文字列へデコードする
 */
export function decodeBase64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, "");
  if (!cleaned) return "";
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * リポジトリ内パスをスラッシュ区切りのセグメント単位で URL エンコードする
 */
export function encodeGitHubPath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * エラーメッセージやログ出力から GitHub PAT・Bearer トークン等の秘密情報を `[REDACTED]` へ完全マスクする
 */
export function sanitizeSecretFromText(
  text: string,
  extraSecrets?: readonly string[],
): string {
  if (!text) return "";
  let sanitized = text;

  if (extraSecrets && extraSecrets.length > 0) {
    const ordered = [...extraSecrets]
      .map((s) => s.trim())
      .filter((s) => s.length >= 6)
      .sort((a, b) => b.length - a.length);
    for (const secret of ordered) {
      const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sanitized = sanitized.replace(new RegExp(escaped, "g"), "[REDACTED]");
    }
  }

  return sanitized
    .replace(/(?<![A-Za-z0-9])github_pat_[A-Za-z0-9_]{4,}/g, "[REDACTED]")
    .replace(
      /(?<![A-Za-z0-9])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{4,}/g,
      "[REDACTED]",
    )
    .replace(
      /\bAuthorization\s*:\s*(?:(?:Bearer|Basic|Token)\s+)?(?:\[REDACTED\]|[^\s"'`,;]+)/gi,
      "Authorization: [REDACTED]",
    )
    .replace(/\bBearer\s+(?:\[REDACTED\]|[^\s"'`,;]+)/gi, "[REDACTED]")
    .replace(
      /\bBasic\s+(?:\[REDACTED\]|(?:[A-Za-z0-9+/]{6,}={0,2}|[^\s"'`,;]*:[^\s"'`,;]+))(?=$|[\s"'`,;)])/gi,
      "[REDACTED]",
    )
    .replace(
      /\btoken\s+(?:\[REDACTED\]|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+|[^\s"'`,;]{8,})/gi,
      "[REDACTED]",
    )
    .replace(
      /(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
      "$1[REDACTED]:[REDACTED]@",
    )
    .replace(/(https?:\/\/)([^:@/\s]+)@/gi, "$1[REDACTED]@");
}

/** GitHub オーナー名（ユーザー / Org）の厳格検証 */
export function isValidGitHubOwner(owner: string): boolean {
  const trimmed = owner.trim();
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(trimmed);
}

/** GitHub リポジトリ名の厳格検証（パストラバーサル `.` / `..` や制御文字を遮断） */
export function isValidGitHubRepo(repo: string): boolean {
  const trimmed = repo.trim();
  if (
    !trimmed ||
    trimmed === "." ||
    trimmed === ".." ||
    trimmed.includes("..")
  ) {
    return false;
  }
  return /^[A-Za-z0-9._-]{1,100}$/.test(trimmed);
}

/** Git ブランチ名の安全検証 */
export function isValidGitBranchName(branch: string): boolean {
  const trimmed = branch.trim();
  if (!trimmed || trimmed.length > 255) return false;
  if (/[\u0000-\u0020\u007f~^:?*[\\\]]/.test(trimmed)) return false;
  if (
    trimmed.startsWith("/") ||
    trimmed.endsWith("/") ||
    trimmed.startsWith(".") ||
    trimmed.endsWith(".") ||
    trimmed.startsWith("-") ||
    trimmed.endsWith(".lock") ||
    trimmed.includes("..") ||
    trimmed.includes("//") ||
    trimmed.includes("@{")
  ) {
    return false;
  }
  const segments = trimmed.split("/");
  return segments.every(
    (seg) =>
      seg.length > 0 &&
      seg !== "." &&
      seg !== ".." &&
      !seg.startsWith(".") &&
      !seg.endsWith(".lock"),
  );
}

/** 公開サイトテーマ設定パスの厳格検証（`.json` 拡張子必須・パストラバーサルおよび `.git`/`.github` 配下禁止） */
export function sanitizeSiteThemePath(rawPath: string): string {
  const clean = sanitizePathSegment(
    rawPath,
    "有効な公開サイトテーマ設定ファイルパスを指定してください",
  );
  const lower = clean.toLowerCase();
  if (
    lower === ".git" ||
    lower.startsWith(".git/") ||
    lower === ".github" ||
    lower.startsWith(".github/")
  ) {
    throw new Error(
      "公開サイトテーマ設定ファイルパスに .git / .github 配下は指定できません",
    );
  }
  if (!lower.endsWith(".json")) {
    throw new Error(
      "公開サイトテーマ設定ファイルパスは .json 拡張子で指定してください",
    );
  }
  return clean;
}

/**
 * URL エンコードされた隠蔽文字列も含めて危険なパス文字・トラバーサルを検出する
 */
function hasPathTraversalPattern(raw: string): boolean {
  if (/[\u0000-\u001f\u007f]/.test(raw)) return true;
  if (/^[A-Za-z]:/.test(raw.trim())) return true;
  if (/%(?:2e|2f|5c|00)/i.test(raw)) {
    try {
      const decoded = decodeURIComponent(raw);
      const decodedSegments = decoded.replace(/\\/g, "/").split("/");
      if (decodedSegments.some((seg) => seg === "." || seg === "..")) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

/**
 * パス文字列を正規化しパストラバーサルを検証する
 */
function sanitizePathSegment(raw: string, errorMessage: string): string {
  if (hasPathTraversalPattern(raw)) {
    throw new Error(errorMessage);
  }
  const normalized = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  const segments = normalized.split("/");
  if (
    !normalized ||
    segments.some((seg) => seg === "" || seg === "." || seg === "..")
  ) {
    throw new Error(errorMessage);
  }
  return normalized;
}

/**
 * ディレクトリパスを正規化しパストラバーサルを検証する（空文字はルートとして許容）
 */
function sanitizeDirectoryPath(
  rawDir: string | undefined,
  fallback: string,
  errorMessage: string,
): string {
  if (rawDir === undefined) {
    return sanitizePathSegment(fallback, errorMessage);
  }
  const trimmed = rawDir.trim();
  if (!trimmed) {
    return "";
  }
  return sanitizePathSegment(trimmed, errorMessage);
}

/**
 * 記事スラグと格納ディレクトリからパストラバーサルを除外した安全な保存パスを構築する
 */
export function buildArticleFilePath(contentDir: string, slug: string): string {
  const cleanDir = sanitizeDirectoryPath(
    contentDir,
    "content/article",
    "有効な記事ディレクトリ（contentDir）を指定してください",
  );
  const cleanSlug = sanitizePathSegment(
    slug,
    "有効な記事ファイル名（slug）を指定してください",
  );
  const fileName = /\.(md|mdx)$/i.test(cleanSlug)
    ? cleanSlug
    : `${cleanSlug}.md`;
  return cleanDir ? `${cleanDir}/${fileName}` : fileName;
}

/**
 * 画像ファイル名と格納ディレクトリから安全なアセット保存パスを構築する
 */
export function buildAssetFilePath(
  assetsDir: string,
  fileName: string,
): string {
  const cleanDir = sanitizeDirectoryPath(
    assetsDir,
    "public/images",
    "有効なメディア保存ディレクトリ（mediaDir / assetsDir）を指定してください",
  );
  const cleanFileName = sanitizePathSegment(
    fileName,
    "有効な画像ファイル名を指定してください",
  );
  return cleanDir ? `${cleanDir}/${cleanFileName}` : cleanFileName;
}

/**
 * `mediaPublicPath` プレフィックスを正規化しパストラバーサル・危険スキームを拒否する
 */
export function normalizeMediaPublicPath(
  rawPublicPath: string,
  errorMessage = "有効な公開メディアパス（mediaPublicPath）を指定してください",
): string {
  const trimmed = rawPublicPath.trim();
  if (!trimmed) {
    throw new Error(errorMessage);
  }
  if (
    /[\u0000-\u001f\u007f\\<>"]/.test(trimmed) ||
    hasPathTraversalPattern(trimmed) ||
    trimmed.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    throw new Error(errorMessage);
  }
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  if (!stripped) {
    return "/";
  }
  const cleanRelative = sanitizePathSegment(stripped, errorMessage);
  return `/${cleanRelative}`;
}

/**
 * アセットのリポジトリパスと `mediaPublicPath` から Markdown 埋め込み用パスを導出する
 */
export function buildMediaPublicPath(
  repoPath: string,
  mediaPublicPath?: string,
): string {
  if (mediaPublicPath !== undefined && mediaPublicPath.trim() !== "") {
    const cleanPrefix = normalizeMediaPublicPath(mediaPublicPath);
    const cleanRepoPath = sanitizePathSegment(
      repoPath,
      "有効なメディアパスを指定してください",
    );
    const fileName = cleanRepoPath.split("/").pop() ?? cleanRepoPath;
    return cleanPrefix === "/" ? `/${fileName}` : `${cleanPrefix}/${fileName}`;
  }
  const normalized = repoPath.replace(/^\/+/, "");
  if (normalized.startsWith("public/")) {
    return `/${normalized.slice("public/".length)}`;
  }
  return `/${normalized}`;
}

/**
 * ファイル名から拡張子を除去したスラグを抽出する
 */
function stripMarkdownExtension(fileName: string): string {
  return fileName.replace(/\.(md|mdx)$/i, "");
}

/** Storage 抽象（ブラウザ `localStorage` / `sessionStorage` およびテスト用モック対応） */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** GitHub API エラーレスポンスの部分型 */
interface GitHubErrorPayload {
  message?: string;
}

/** GitHub Contents API の単一アイテムレスポンス部分型 */
interface GitHubContentItem {
  type?: string;
  name?: string;
  path?: string;
  sha?: string;
  size?: number;
  content?: string;
  encoding?: string;
  html_url?: string;
  download_url?: string;
}

/** GitHub Contents PUT レスポンス部分型 */
interface GitHubWriteResponse {
  content?: {
    path?: string;
    sha?: string;
    download_url?: string;
  };
}

/** GitHub Repo メタデータ部分型 */
interface GitHubRepoResponse {
  default_branch?: string;
  permissions?: {
    push?: boolean;
    pull?: boolean;
    admin?: boolean;
  };
}

/** グローバル Web Storage 参照を SecurityError 耐性付きで取得する */
function safeGetGlobalStorage(
  kind: "localStorage" | "sessionStorage",
): KeyValueStorage | null {
  try {
    const ref = globalThis[kind];
    return ref !== undefined ? ref : null;
  } catch {
    return null;
  }
}

/** ストレージ読取（例外時は null） */
function safeStorageGet(
  storage: KeyValueStorage | null,
  key: string,
): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** ストレージ書込（QuotaExceededError / SecurityError 耐性） */
function safeStorageSet(
  storage: KeyValueStorage | null,
  key: string,
  value: string,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** ストレージ削除（例外時は無視） */
function safeStorageRemove(storage: KeyValueStorage | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ストレージ利用不可時は無視
  }
}

/**
 * GitHub API リクエスト用の共通ヘッダーを構築する
 */
function buildAuthHeaders(
  cleanToken: string,
  hasJsonBody = false,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${cleanToken}`,
    Accept: "application/vnd.github+json",
  };
  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

/**
 * GitHub API エラーレスポンスから PAT をマスクした安全なエラーメッセージを取り出す
 */
async function readGitHubErrorMessage(
  response: Response,
  extraSecrets?: readonly string[],
): Promise<string> {
  let rawMessage = "";
  const bodyText = await response.text().catch(() => "");
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as GitHubErrorPayload;
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        rawMessage = parsed.message;
      } else {
        rawMessage = bodyText;
      }
    } catch {
      rawMessage = bodyText;
    }
  }
  const fallback = rawMessage || response.statusText || "不明なエラー";
  return sanitizeSecretFromText(fallback, extraSecrets);
}

/**
 * 例外オブジェクトから PAT をマスクした安全なエラー文字列を生成する
 */
function formatSafeErrorMessage(
  err: unknown,
  extraSecrets?: readonly string[],
): string {
  const raw = err instanceof Error ? err.message : String(err);
  return sanitizeSecretFromText(raw, extraSecrets);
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

    this.localStorageRef =
      options?.storage !== undefined
        ? options.storage
        : safeGetGlobalStorage("localStorage");

    this.sessionStorageRef =
      options?.sessionStorage !== undefined
        ? options.sessionStorage
        : options?.storage !== undefined
          ? null
          : safeGetGlobalStorage("sessionStorage");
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
        assetsDir:
          typeof parsed.assetsDir === "string" && parsed.assetsDir.trim()
            ? parsed.assetsDir.trim()
            : fallback.assetsDir,
      };
      const mediaDir =
        typeof parsed.mediaDir === "string" && parsed.mediaDir.trim()
          ? parsed.mediaDir.trim()
          : fallback.mediaDir;
      if (mediaDir) {
        result.mediaDir = mediaDir;
      }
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
    const assetsDir = sanitizeDirectoryPath(
      config.assetsDir?.trim() || "public/images",
      "public/images",
      "有効なアセットディレクトリ（assetsDir）を指定してください",
    );

    const normalized: WeBlogRepoConfig = {
      owner,
      repo,
      branch,
      contentDir,
      assetsDir,
    };
    if (config.mediaDir?.trim()) {
      normalized.mediaDir = sanitizeDirectoryPath(
        config.mediaDir,
        "public/images",
        "有効な mediaDir を指定してください",
      );
    }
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

  /** 共通の owner / repo / branch / token バリデーション */
  private validateCredentials(
    repoConfig: WeBlogRepoConfig,
    token: string,
  ):
    | { ok: true; owner: string; repo: string; cleanToken: string }
    | { ok: false; message: string } {
    const owner = repoConfig.owner.trim();
    const repo = repoConfig.repo.trim();
    if (!owner || !repo) {
      return {
        ok: false,
        message: "リポジトリの owner / repo が設定されていません",
      };
    }
    if (!isValidGitHubOwner(owner)) {
      return {
        ok: false,
        message:
          "リポジトリの owner 形式が不正です（英数字とハイフンのみ指定可能）",
      };
    }
    if (!isValidGitHubRepo(repo)) {
      return {
        ok: false,
        message:
          "リポジトリの repo 形式が不正です（パストラバーサルや不正文字は使用できません）",
      };
    }
    const branch = repoConfig.branch?.trim();
    if (branch && !isValidGitBranchName(branch)) {
      return {
        ok: false,
        message: "リポジトリの branch 名に不正な文字が含まれています",
      };
    }
    const cleanToken = token.trim();
    if (!cleanToken) {
      return {
        ok: false,
        message: "先に GitHub トークンを保存してください",
      };
    }
    return { ok: true, owner, repo, cleanToken };
  }

  /**
   * 対象リポジトリへの接続・認証および書き込み権限を確認する
   */
  async verifyConnection(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogConnectionResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, message: valid.message };
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}`;

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: buildAuthHeaders(valid.cleanToken),
      });

      if (response.ok) {
        const data = (await response
          .json()
          .catch(() => ({}))) as GitHubRepoResponse;
        const canPush = data.permissions?.push;
        const permissionNote =
          canPush === false
            ? "（読み取り専用権限のため記事の保存はできません）"
            : "";
        return {
          ok: true,
          defaultBranch: data.default_branch,
          permissions: data.permissions,
          status: response.status,
          message: `接続に成功しました (${valid.owner}/${valid.repo})${permissionNote}`,
        };
      }

      if (response.status === 401) {
        return {
          ok: false,
          status: 401,
          message:
            "認証に失敗しました (401)。Fine-grained PAT が有効か確認してください",
        };
      }
      if (response.status === 403) {
        return {
          ok: false,
          status: 403,
          message:
            "リポジトリへのアクセス権限がありません (403)。PAT の権限設定を確認してください",
        };
      }
      if (response.status === 404) {
        return {
          ok: false,
          status: 404,
          message:
            "リポジトリが見つかりません (404)。owner / repo 名または PAT の対象リポジトリ設定を確認してください",
        };
      }

      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        status: response.status,
        message: `GitHub API エラー (${response.status}): ${apiMsg}`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 指定ディレクトリの Markdown 記事一覧を取得する
   */
  async listArticles(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogListArticlesResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, items: [], message: valid.message };
    }

    let contentDir: string;
    try {
      contentDir = sanitizeDirectoryPath(
        repoConfig.contentDir,
        "content/article",
        "有効な記事ディレクトリ（contentDir）を指定してください",
      );
    } catch (err) {
      return {
        ok: false,
        items: [],
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }
    const encodedDir = encodeGitHubPath(contentDir);
    const branch = repoConfig.branch?.trim();
    const query = branch ? `?ref=${encodeURIComponent(branch)}` : "";
    const contentsPath = encodedDir ? `/contents/${encodedDir}` : "/contents";
    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}${contentsPath}${query}`;

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: buildAuthHeaders(valid.cleanToken),
      });

      if (response.status === 404) {
        return {
          ok: true,
          items: [],
          status: 404,
          message: `ディレクトリ (${contentDir || "/"}) にまだ記事がありません`,
        };
      }

      if (!response.ok) {
        const apiMsg = await readGitHubErrorMessage(response, [
          valid.cleanToken,
        ]);
        return {
          ok: false,
          items: [],
          status: response.status,
          message: `記事一覧の取得に失敗しました (${response.status}): ${apiMsg}`,
        };
      }

      const raw = (await response.json()) as unknown;
      if (!Array.isArray(raw)) {
        return {
          ok: false,
          items: [],
          status: response.status,
          message: "指定された contentDir はディレクトリではありません",
        };
      }

      const items: WeBlogCmsArticleSummary[] = [];
      for (const entry of raw) {
        const item = entry as GitHubContentItem;
        if (
          item.type !== "file" ||
          typeof item.name !== "string" ||
          !/\.(md|mdx)$/i.test(item.name) ||
          typeof item.path !== "string" ||
          typeof item.sha !== "string"
        ) {
          continue;
        }
        items.push({
          name: item.name,
          slug: stripMarkdownExtension(item.name),
          path: item.path,
          sha: item.sha,
          size: typeof item.size === "number" ? item.size : 0,
          htmlUrl: item.html_url,
        });
      }

      items.sort((a, b) => a.name.localeCompare(b.name, "ja"));

      return {
        ok: true,
        items,
        status: response.status,
        message: `${items.length} 件の記事を取得しました`,
      };
    } catch (err) {
      return {
        ok: false,
        items: [],
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 記事のスラグまたはフルパスをリポジトリ内パスへ解決する
   */
  private resolveArticlePath(
    repoConfig: WeBlogRepoConfig,
    slugOrPath: string,
  ): string {
    const contentDir = sanitizeDirectoryPath(
      repoConfig.contentDir,
      "content/article",
      "有効な記事ディレクトリ（contentDir）を指定してください",
    );
    const cleaned = sanitizePathSegment(
      slugOrPath,
      "有効な記事ファイル名（slug または path）を指定してください",
    );

    if (
      contentDir &&
      (cleaned === contentDir || cleaned.startsWith(`${contentDir}/`))
    ) {
      return /\.(md|mdx)$/i.test(cleaned) ? cleaned : `${cleaned}.md`;
    }
    return buildArticleFilePath(contentDir, cleaned);
  }

  /**
   * 個別記事の本文・frontmatter・SHA を取得する
   */
  async getArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    slugOrPath: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogGetArticleResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, message: valid.message };
    }

    let filePath: string;
    try {
      filePath = this.resolveArticlePath(repoConfig, slugOrPath);
    } catch (err) {
      return {
        ok: false,
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const branch = repoConfig.branch?.trim();
    const query = branch ? `?ref=${encodeURIComponent(branch)}` : "";
    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}${query}`;

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: buildAuthHeaders(valid.cleanToken),
      });

      if (!response.ok) {
        const apiMsg = await readGitHubErrorMessage(response, [
          valid.cleanToken,
        ]);
        return {
          ok: false,
          status: response.status,
          message: `記事 (${filePath}) の取得に失敗しました (${response.status}): ${apiMsg}`,
        };
      }

      const item = (await response.json()) as GitHubContentItem;
      if (typeof item.sha !== "string" || typeof item.content !== "string") {
        return {
          ok: false,
          status: response.status,
          message:
            "記事データの形式が不正です（content / sha が不足しています）",
        };
      }

      const raw = decodeBase64ToUtf8(item.content);
      const parsed = parseArticleMarkdown(raw);
      const resolvedPath = item.path ?? filePath;
      const baseName = resolvedPath.split("/").pop() ?? resolvedPath;

      return {
        ok: true,
        status: response.status,
        article: {
          slug: stripMarkdownExtension(baseName),
          path: resolvedPath,
          sha: item.sha,
          raw,
          data: parsed.data,
          body: parsed.body,
        },
        message: `記事 (${resolvedPath}) を読み込みました`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する
   * （新規作成時は既存ファイルの事前確認を行い、意図しない上書きを防止する）
   */
  async publishArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    input: WeBlogPublishInput,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogPublishResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return {
        ok: false,
        path: "",
        message: valid.message,
      };
    }

    let filePath: string;
    try {
      const explicitPath = input.path?.trim();
      if (explicitPath) {
        const cleanExplicit = sanitizePathSegment(
          explicitPath,
          "有効な記事ファイルパス（path）を指定してください",
        );
        if (!/\.(md|mdx)$/i.test(cleanExplicit)) {
          throw new Error(
            "記事ファイルパス（path）は .md または .mdx 拡張子である必要があります",
          );
        }
        filePath = this.resolveArticlePath(repoConfig, cleanExplicit);
      } else {
        filePath = buildArticleFilePath(
          repoConfig.contentDir ?? "content/article",
          input.slug,
        );
      }
    } catch (err) {
      return {
        ok: false,
        path: "",
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const sha = input.sha?.trim();
    const mode = input.mode ?? (sha ? "update" : "create");

    if (mode === "update" && !sha) {
      return {
        ok: false,
        path: filePath,
        message:
          "既存記事の更新にはファイル SHA が必要です。最新の記事を再読み込みしてから保存してください",
      };
    }

    const branch = repoConfig.branch?.trim();
    const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

    if (mode === "create") {
      const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : "";
      try {
        const checkResponse = await fetchImpl(`${contentsUrl}${refQuery}`, {
          method: "GET",
          headers: buildAuthHeaders(valid.cleanToken),
        });

        if (checkResponse.ok) {
          const existing = (await checkResponse
            .json()
            .catch(() => ({}))) as GitHubContentItem;
          const existingSha =
            typeof existing.sha === "string" ? existing.sha : undefined;
          return {
            ok: false,
            path: filePath,
            status: 409,
            conflict: true,
            existingSha,
            message: `同名の記事ファイル (${filePath}) が既に存在するため新規作成を中止しました (409 Conflict)。上書きする場合は既存記事を開いて更新するか、別のファイル名 (slug) を指定してください`,
          };
        }

        if (checkResponse.status !== 404) {
          const apiMsg = await readGitHubErrorMessage(checkResponse, [
            valid.cleanToken,
          ]);
          return {
            ok: false,
            path: filePath,
            status: checkResponse.status,
            message: `記事 (${filePath}) の事前確認に失敗しました (${checkResponse.status}): ${apiMsg}`,
          };
        }
      } catch (err) {
        return {
          ok: false,
          path: filePath,
          message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
        };
      }
    }

    const markdown = buildArticleMarkdown(input);
    const encodedContent = encodeUtf8ToBase64(markdown);
    const isUpdate = mode === "update";
    const commitMessage =
      input.commitMessage?.trim() ||
      (isUpdate
        ? `Change: 記事「${input.title.trim()}」を更新`
        : `Add: 記事「${input.title.trim()}」を投稿`);

    const payload: Record<string, string> = {
      message: commitMessage,
      content: encodedContent,
    };
    if (sha) {
      payload.sha = sha;
    }
    if (branch) {
      payload.branch = branch;
    }

    try {
      const response = await fetchImpl(contentsUrl, {
        method: "PUT",
        headers: buildAuthHeaders(valid.cleanToken, true),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const resData = (await response
          .json()
          .catch(() => ({}))) as GitHubWriteResponse;
        return {
          ok: true,
          path: resData.content?.path ?? filePath,
          sha: resData.content?.sha,
          status: response.status,
          message: isUpdate
            ? `記事 (${filePath}) を更新しました`
            : `記事 (${filePath}) の送信に成功しました`,
        };
      }

      if (response.status === 409 || (!isUpdate && response.status === 422)) {
        return {
          ok: false,
          path: filePath,
          status: response.status,
          conflict: true,
          message: isUpdate
            ? "記事の保存が競合しました (409 Conflict)。リモート側で更新されているため、最新の記事を再読み込みしてからやり直してください"
            : `同名の記事ファイル (${filePath}) が既に存在するか競合しました (${response.status})。別のファイル名 (slug) を指定するか、既存記事を開いて更新してください`,
        };
      }

      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        path: filePath,
        status: response.status,
        message: `GitHub API エラー (${response.status}): ${apiMsg}`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 指定リポジトリの記事ファイルを削除する
   */
  async deleteArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    pathOrSlug: string,
    sha: string,
    message?: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogDeleteResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, path: "", message: valid.message };
    }

    const cleanSha = sha.trim();
    if (!cleanSha) {
      return {
        ok: false,
        path: "",
        message: "削除に必要なファイル SHA が指定されていません",
      };
    }

    let filePath: string;
    try {
      filePath = this.resolveArticlePath(repoConfig, pathOrSlug);
    } catch (err) {
      return {
        ok: false,
        path: "",
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const payload: Record<string, string> = {
      message: message?.trim() || `Remove: 記事 (${filePath}) を削除`,
      sha: cleanSha,
    };
    if (repoConfig.branch?.trim()) {
      payload.branch = repoConfig.branch.trim();
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

    try {
      const response = await fetchImpl(url, {
        method: "DELETE",
        headers: buildAuthHeaders(valid.cleanToken, true),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        return {
          ok: true,
          path: filePath,
          status: response.status,
          message: `記事 (${filePath}) を削除しました`,
        };
      }

      if (response.status === 409) {
        return {
          ok: false,
          path: filePath,
          status: 409,
          message:
            "記事の削除が競合しました (409 Conflict)。最新の記事一覧を再読み込みしてからやり直してください",
        };
      }

      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        path: filePath,
        status: response.status,
        message: `記事の削除に失敗しました (${response.status}): ${apiMsg}`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` / `assetsDir` へアップロードする
   */
  async uploadImage(
    repoConfig: WeBlogRepoConfig,
    token: string,
    fileName: string,
    bytes: Uint8Array,
    assetsDirOrOptions?: string | WeBlogUploadImageOptions,
    message?: string,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogUploadImageResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return {
        ok: false,
        path: "",
        markdownPath: "",
        message: valid.message,
      };
    }

    if (bytes.byteLength === 0) {
      return {
        ok: false,
        path: "",
        markdownPath: "",
        message: "空の画像ファイルはアップロードできません",
      };
    }
    if (bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
      return {
        ok: false,
        path: "",
        markdownPath: "",
        message: "画像ファイルサイズが上限（10 MB）を超えています",
      };
    }

    const uploadOptions =
      typeof assetsDirOrOptions === "object" && assetsDirOrOptions !== null
        ? assetsDirOrOptions
        : undefined;
    const explicitDir =
      typeof assetsDirOrOptions === "string"
        ? assetsDirOrOptions
        : (uploadOptions?.mediaDir ?? uploadOptions?.assetsDir);

    const targetDir =
      explicitDir ??
      repoConfig.mediaDir ??
      repoConfig.assetsDir ??
      this.defaultMediaDir ??
      "public/images";
    const targetPublicPath =
      uploadOptions?.mediaPublicPath ??
      repoConfig.mediaPublicPath ??
      this.defaultMediaPublicPath;

    let filePath: string;
    let publicMarkdownPath: string;
    try {
      filePath = buildAssetFilePath(targetDir, fileName);
      publicMarkdownPath = buildMediaPublicPath(filePath, targetPublicPath);
    } catch (err) {
      return {
        ok: false,
        path: "",
        markdownPath: "",
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const commitMsg =
      uploadOptions?.message?.trim() ||
      message?.trim() ||
      `Add: 画像 (${fileName.trim()}) を追加`;

    const payload: Record<string, string> = {
      message: commitMsg,
      content: encodeBytesToBase64(bytes),
    };
    if (repoConfig.branch?.trim()) {
      payload.branch = repoConfig.branch.trim();
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

    try {
      const response = await fetchImpl(url, {
        method: "PUT",
        headers: buildAuthHeaders(valid.cleanToken, true),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const resData = (await response
          .json()
          .catch(() => ({}))) as GitHubWriteResponse;
        const resolvedPath = resData.content?.path ?? filePath;
        const resolvedMarkdownPath =
          targetPublicPath !== undefined && targetPublicPath.trim() !== ""
            ? publicMarkdownPath
            : buildMediaPublicPath(resolvedPath);
        return {
          ok: true,
          path: resolvedPath,
          markdownPath: resolvedMarkdownPath,
          sha: resData.content?.sha,
          downloadUrl: resData.content?.download_url,
          status: response.status,
          message: `画像 (${resolvedPath}) をアップロードしました`,
        };
      }

      if (response.status === 409 || response.status === 422) {
        return {
          ok: false,
          path: filePath,
          markdownPath: "",
          conflict: true,
          status: response.status,
          message: `同名の画像ファイルが既に存在するか競合しました (${response.status})。ファイル名を変更して再試行してください`,
        };
      }

      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        path: filePath,
        markdownPath: "",
        status: response.status,
        message: `画像のアップロードに失敗しました (${response.status}): ${apiMsg}`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        markdownPath: "",
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する
   * （404 の場合は未作成状態として既定値を返す）
   */
  async getSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    path = DEFAULT_SITE_THEME_PATH,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogGetSiteThemeResult> {
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, path, message: valid.message };
    }

    let filePath: string;
    try {
      filePath = sanitizeSiteThemePath(path);
    } catch (err) {
      return {
        ok: false,
        path,
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const branch = repoConfig.branch?.trim();
    const query = branch ? `?ref=${encodeURIComponent(branch)}` : "";
    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}${query}`;

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: buildAuthHeaders(valid.cleanToken),
      });

      if (response.status === 404) {
        return {
          ok: true,
          path: filePath,
          config: createDefaultSiteThemeConfig(),
          isDefault: true,
          status: 404,
          message: `公開サイトテーマ設定 (${filePath}) は未作成のため既定値を使用しています`,
        };
      }

      if (!response.ok) {
        const apiMsg = await readGitHubErrorMessage(response, [
          valid.cleanToken,
        ]);
        return {
          ok: false,
          path: filePath,
          status: response.status,
          message: `公開サイトテーマ設定 (${filePath}) の取得に失敗しました (${response.status}): ${apiMsg}`,
        };
      }

      const item = (await response.json()) as GitHubContentItem;
      if (typeof item.sha !== "string" || typeof item.content !== "string") {
        return {
          ok: false,
          path: filePath,
          status: response.status,
          message:
            "公開サイトテーマ設定の形式が不正です（content / sha が不足しています）",
        };
      }

      const rawText = decodeBase64ToUtf8(item.content);
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return {
          ok: false,
          path: item.path ?? filePath,
          status: response.status,
          message: `公開サイトテーマ設定 (${filePath}) の JSON 解析に失敗しました`,
        };
      }

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {
          ok: false,
          path: item.path ?? filePath,
          status: response.status,
          message: `公開サイトテーマ設定 (${filePath}) は JSON オブジェクトである必要があります`,
        };
      }

      const config = normalizeSiteThemeConfig(
        parsed as Partial<WeBlogSiteThemeConfig>,
      );
      const resolvedPath = item.path ?? filePath;
      return {
        ok: true,
        path: resolvedPath,
        config,
        sha: item.sha,
        isDefault: false,
        status: response.status,
        message: `公開サイトテーマ設定 (${resolvedPath}) を読み込みました`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }

  /**
   * 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する
   */
  async saveSiteThemeConfig(
    repoConfig: WeBlogRepoConfig,
    token: string,
    config: WeBlogSiteThemeConfig,
    options?: WeBlogSaveSiteThemeOptions,
    fetchImpl: FetchLike = fetch,
  ): Promise<WeBlogSaveSiteThemeResult> {
    const targetPath = options?.path ?? DEFAULT_SITE_THEME_PATH;
    const valid = this.validateCredentials(repoConfig, token);
    if (!valid.ok) {
      return { ok: false, path: targetPath, message: valid.message };
    }

    let filePath: string;
    try {
      filePath = sanitizeSiteThemePath(targetPath);
    } catch (err) {
      return {
        ok: false,
        path: targetPath,
        message: formatSafeErrorMessage(err, [valid.cleanToken]),
      };
    }

    const normalized = normalizeSiteThemeConfig(config);
    const serialized = `${JSON.stringify(normalized, null, 2)}\n`;
    const sha = options?.sha?.trim();
    const isUpdate = Boolean(sha);
    const commitMessage =
      options?.commitMessage?.trim() ||
      (isUpdate
        ? "Change: 公開サイトテーマ設定を更新"
        : "Add: 公開サイトテーマ設定を作成");

    const payload: Record<string, string> = {
      message: commitMessage,
      content: encodeUtf8ToBase64(serialized),
    };
    if (sha) {
      payload.sha = sha;
    }
    if (repoConfig.branch?.trim()) {
      payload.branch = repoConfig.branch.trim();
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

    try {
      const response = await fetchImpl(url, {
        method: "PUT",
        headers: buildAuthHeaders(valid.cleanToken, true),
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const resData = (await response
          .json()
          .catch(() => ({}))) as GitHubWriteResponse;
        const resolvedPath = resData.content?.path ?? filePath;
        return {
          ok: true,
          path: resolvedPath,
          sha: resData.content?.sha,
          status: response.status,
          message: isUpdate
            ? `公開サイトテーマ設定 (${resolvedPath}) を更新しました`
            : `公開サイトテーマ設定 (${resolvedPath}) を作成しました`,
        };
      }

      if (response.status === 409) {
        return {
          ok: false,
          path: filePath,
          status: 409,
          message:
            "公開サイトテーマ設定の保存が競合しました (409 Conflict)。最新の設定を再読み込みしてからやり直してください",
        };
      }

      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        path: filePath,
        status: response.status,
        message: `公開サイトテーマ設定の保存に失敗しました (${response.status}): ${apiMsg}`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }
}
