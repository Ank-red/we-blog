import {
  deleteArticleOp,
  getArticleOp,
  listArticlesOp,
  publishArticleOp,
  verifyConnectionOp,
} from "./githubArticles.js";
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
} from "./githubBase64.js";
import {
  safeGetGlobalStorage,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from "./githubHttp.js";
import {
  DEFAULT_SITE_THEME_PATH,
  getSiteThemeConfigOp,
  MAX_IMAGE_UPLOAD_BYTES,
  saveSiteThemeConfigOp,
  uploadImageOp,
} from "./githubMedia.js";
import { buildArticleMarkdown } from "./markdown.js";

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
};
export const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";
export const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";
export const DEFAULT_REPO_STORAGE_KEY = "we_blog_repo";
export const DEFAULT_STORAGE_MODE_KEY = "we_blog_storage_mode";
function resolveClientStorages(options) {
  const localStorageRef =
    options?.storage !== undefined
      ? options.storage
      : safeGetGlobalStorage("localStorage");
  let sessionStorageRef;
  if (options?.sessionStorage !== undefined) {
    sessionStorageRef = options.sessionStorage;
  } else if (options?.storage !== undefined) {
    sessionStorageRef = null;
  } else {
    sessionStorageRef = safeGetGlobalStorage("sessionStorage");
  }
  return { localStorageRef, sessionStorageRef };
}

export class WeBlogGithubClient {
  storageKey;
  themeStorageKey;
  repoStorageKey;
  storageModeKey;
  defaultMediaDir;
  defaultMediaPublicPath;
  localStorageRef;
  sessionStorageRef;
  constructor(options) {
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
  loadStorageMode() {
    const raw = safeStorageGet(this.localStorageRef, this.storageModeKey);
    return raw === "session" ? "session" : "local";
  }
  saveStorageMode(mode) {
    const normalized = mode === "session" ? "session" : "local";
    safeStorageSet(this.localStorageRef, this.storageModeKey, normalized);
  }
  resolveTokenStorage(mode) {
    const effective = mode ?? this.loadStorageMode();
    if (effective === "session") {
      return this.sessionStorageRef ?? this.localStorageRef;
    }
    return this.localStorageRef;
  }
  loadToken(mode) {
    const primary = this.resolveTokenStorage(mode);
    const saved = safeStorageGet(primary, this.storageKey);
    if (saved) return saved;
    if (mode === undefined && this.loadStorageMode() === "local") {
      return safeStorageGet(this.sessionStorageRef, this.storageKey) ?? "";
    }
    return "";
  }
  saveToken(token, mode) {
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
  clearToken() {
    safeStorageRemove(this.localStorageRef, this.storageKey);
    safeStorageRemove(this.sessionStorageRef, this.storageKey);
  }
  loadRepoConfig(fallback) {
    const raw = safeStorageGet(this.localStorageRef, this.repoStorageKey);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      const result = {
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
  saveRepoConfig(config) {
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
    const normalized = {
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
  clearRepoConfig() {
    safeStorageRemove(this.localStorageRef, this.repoStorageKey);
  }
  loadTheme(fallback) {
    const raw = safeStorageGet(this.localStorageRef, this.themeStorageKey);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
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
  saveTheme(theme) {
    safeStorageSet(
      this.localStorageRef,
      this.themeStorageKey,
      JSON.stringify(theme),
    );
  }
  withDefaultRepoMedia(repoConfig) {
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
  verifyConnection(repoConfig, token, fetchImpl = fetch) {
    return verifyConnectionOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      fetchImpl,
    );
  }
  listArticles(repoConfig, token, fetchImpl = fetch) {
    return listArticlesOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      fetchImpl,
    );
  }
  getArticle(repoConfig, token, slugOrPath, fetchImpl = fetch) {
    return getArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      slugOrPath,
      fetchImpl,
    );
  }
  publishArticle(repoConfig, token, input, fetchImpl = fetch) {
    return publishArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      input,
      fetchImpl,
    );
  }
  deleteArticle(repoConfig, token, pathOrSlug, options) {
    return deleteArticleOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      pathOrSlug,
      options,
    );
  }
  uploadImage(repoConfig, token, file, options) {
    return uploadImageOp(repoConfig, token, file, {
      ...options,
      defaults: {
        mediaDir: this.defaultMediaDir,
        mediaPublicPath: this.defaultMediaPublicPath,
      },
    });
  }
  getSiteThemeConfig(
    repoConfig,
    token,
    path = DEFAULT_SITE_THEME_PATH,
    fetchImpl = fetch,
  ) {
    return getSiteThemeConfigOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      path,
      fetchImpl,
    );
  }
  saveSiteThemeConfig(repoConfig, token, config, options) {
    return saveSiteThemeConfigOp(
      this.withDefaultRepoMedia(repoConfig),
      token,
      config,
      options,
    );
  }
}
