import { isDraftArticle } from "../core/blogArticle.js";
import {
  DEFAULT_DRAFT_STORAGE_KEY,
  WeBlogDraftStorage,
} from "../core/draftStorage.js";
import {
  DEFAULT_SITE_THEME_PATH,
  encodeBytesToBase64,
  MAX_IMAGE_UPLOAD_BYTES,
  sanitizeSecretFromText,
  WeBlogGithubClient,
} from "../core/githubClient.js";
import {
  estimateReadingTimeMinutes,
  extractExcerpt,
  extractExtraFrontmatter,
  insertMarkdownAtCursor,
  renderSafeMarkdownPreview,
} from "../core/markdown.js";
import {
  createDefaultSiteThemeConfig,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
} from "../core/themeEngine.js";
const DEFAULT_CMS_THEME = {
  mode: "auto",
  preset: "beercss",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  customCss: "",
};
const DEFAULT_THEME_CHOICES = [
  { id: DEFAULT_SITE_THEME_ID, name: "BeerCSS Default（内蔵デフォルト）" },
];
const DEFAULT_REPO_CONFIG = {
  owner: "",
  repo: "",
  branch: "prime",
  contentDir: "content/article",
  assetsDir: "public/images",
};
export const DRAFT_IMAGE_PLACEHOLDER_PREFIX = "/__we-blog-draft-image__/";
const SAFE_PREVIEW_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "image/avif",
]);
function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}
function formatDateField(value) {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? value.toISOString().slice(0, 10)
      : "";
  }
  return value.trim();
}
function inferImageExtension(mimeType, rawName) {
  const match = /\.(png|jpe?g|gif|webp|avif|svg)$/i.exec(rawName);
  if (match?.[1]) return match[1].toLowerCase();
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}
function normalizeImageFileName(rawName, mimeType, fromPaste, counter) {
  const cleaned = rawName.trim().replace(/[\\/]+/g, "-");
  if (!fromPaste && cleaned && cleaned !== "image.png") {
    return cleaned;
  }
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    "-",
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const ext = inferImageExtension(mimeType, cleaned);
  if (!cleaned || cleaned === "image.png" || fromPaste) {
    return `pasted-${stamp}-${counter}.${ext}`;
  }
  return cleaned;
}

export class CmsDashboardState {
  activeTab = $state("articles");
  token = $state("");
  isSaved = $state(false);
  storageMode = $state("local");
  repoConfig = $state({ ...DEFAULT_REPO_CONFIG });
  theme = $state({ ...DEFAULT_CMS_THEME });
  resolvedMode = $state("light");
  siteTheme = $state(createDefaultSiteThemeConfig());
  siteThemePath = $state(DEFAULT_SITE_THEME_PATH);
  siteThemeSha = $state(undefined);
  isSiteThemeDefault = $state(true);
  isLoadingSiteTheme = $state(false);
  isSavingSiteTheme = $state(false);
  siteThemeStatusMessage = $state("");
  siteThemeStatusKind = $state("info");
  siteThemeCommitMessage = $state("");
  availableSiteThemes = $state([...DEFAULT_THEME_CHOICES]);
  statusMessage = $state("");
  statusKind = $state("info");
  isCheckingConnection = $state(false);
  connectionStatus = $state("idle");
  connectionMessage = $state("");
  articles = $state([]);
  isLoadingList = $state(false);
  listQuery = $state("");
  deleteTarget = $state(null);
  isDeleting = $state(false);
  discardConfirm = $state(null);
  editingSha = $state(undefined);
  editingPath = $state(undefined);
  slug = $state("new-article");
  title = $state("");
  date = $state(getTodayIsoDate());
  updatedAt = $state("");
  description = $state("");
  category = $state("");
  tagsInput = $state("");
  draft = $state(false);
  cover = $state("");
  author = $state("");
  body = $state("");
  commitMessage = $state("");
  extraFrontmatter = $state({});
  extraFrontmatterText = $state("{}");
  extraFrontmatterError = $state("");
  showPreview = $state(true);
  isLoadingArticle = $state(false);
  isSubmitting = $state(false);
  isUploadingImage = $state(false);
  isDraggingOverEditor = $state(false);
  pendingDraft = $state(null);
  draftSavedAt = $state("");
  localDraftImages = $state([]);
  parsedTags = $derived.by(() => {
    const seen = new Set();
    const list = [];
    for (const part of this.tagsInput.split(/[,、]/)) {
      const cleaned = part.trim();
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      list.push(cleaned);
    }
    return list;
  });
  filteredArticles = $derived.by(() => {
    const query = this.listQuery.trim().toLowerCase();
    if (!query) return this.articles;
    return this.articles.filter(
      (item) =>
        item.slug.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.path.toLowerCase().includes(query),
    );
  });
  localAssetUrlMap = $derived.by(() => {
    const map = {};
    for (const img of this.localDraftImages) {
      if (img.previewUrl) {
        map[img.placeholderPath] = img.previewUrl;
      }
    }
    return map;
  });
  previewHtml = $derived(
    renderSafeMarkdownPreview(this.body, {
      localAssetUrls: this.localAssetUrlMap,
    }),
  );
  readingTimeMinutes = $derived(estimateReadingTimeMinutes(this.body));
  autoExcerpt = $derived(extractExcerpt(this.body, 100));
  isEditingExisting = $derived(Boolean(this.editingSha));
  hasPendingDraft = $derived(this.pendingDraft !== null);
  extraFrontmatterCount = $derived(Object.keys(this.extraFrontmatter).length);
  hasRepoConfig = $derived(
    this.repoConfig.owner.trim().length > 0 &&
      this.repoConfig.repo.trim().length > 0,
  );
  hasUnresolvedDraftImages = $derived(
    this.body.includes(DRAFT_IMAGE_PLACEHOLDER_PREFIX) ||
      this.cover.includes(DRAFT_IMAGE_PLACEHOLDER_PREFIX),
  );
  savedEditorSnapshot = $state("");
  hasUnsavedChanges = $derived(
    this.computeEditorSnapshot() !== this.savedEditorSnapshot,
  );
  canSubmit = $derived(
    this.isSaved &&
      !this.isSubmitting &&
      this.hasRepoConfig &&
      !this.extraFrontmatterError &&
      !this.hasUnresolvedDraftImages &&
      this.slug.trim().length > 0 &&
      this.title.trim().length > 0,
  );
  client;
  draftStorage;
  draftAutoSaveDelayMs;
  confirmDiscardFn;
  discardConfirmResolver = null;
  draftSaveTimer = null;
  pasteCounter = 0;
  loadedSiteThemePath = undefined;
  constructor(options) {
    this.client = options?.client ?? new WeBlogGithubClient();
    this.draftStorage =
      options?.draftStorage ??
      new WeBlogDraftStorage({ storageKey: DEFAULT_DRAFT_STORAGE_KEY });
    this.draftAutoSaveDelayMs = Math.max(
      0,
      options?.draftAutoSaveDelayMs ?? 500,
    );
    this.confirmDiscardFn =
      options?.confirmDiscard ?? ((message) => this.askDiscardConfirm(message));
    if (options?.repoConfig) {
      this.repoConfig = {
        ...DEFAULT_REPO_CONFIG,
        ...options.repoConfig,
      };
    }
    this.theme = {
      ...DEFAULT_CMS_THEME,
      ...options?.initialTheme,
    };
    if (options?.siteThemePath?.trim()) {
      this.setSiteThemePath(options.siteThemePath.trim());
    }
    if (
      options?.availableSiteThemes &&
      options.availableSiteThemes.length > 0
    ) {
      this.availableSiteThemes = [...options.availableSiteThemes];
    }
    this.savedEditorSnapshot = this.computeEditorSnapshot();
  }
  computeEditorSnapshot() {
    return JSON.stringify({
      editingPath: this.editingPath ?? "",
      slug: this.slug,
      title: this.title,
      date: this.date,
      updatedAt: this.updatedAt,
      description: this.description,
      category: this.category,
      tagsInput: this.tagsInput,
      draft: this.draft,
      cover: this.cover,
      author: this.author,
      body: this.body,
      extraFrontmatterText: this.extraFrontmatterText,
    });
  }
  markEditorClean() {
    this.savedEditorSnapshot = this.computeEditorSnapshot();
  }
  askDiscardConfirm(message) {
    this.discardConfirmResolver?.(false);
    this.discardConfirm = { message };
    return new Promise((resolve) => {
      this.discardConfirmResolver = resolve;
    });
  }
  resolveDiscardConfirm(confirmed) {
    const resolve = this.discardConfirmResolver;
    this.discardConfirmResolver = null;
    this.discardConfirm = null;
    resolve?.(confirmed);
  }
  async guardUnsavedChanges(actionLabel, force) {
    if (force || !this.hasUnsavedChanges) {
      return true;
    }
    const confirmed = await this.confirmDiscardFn(
      `未保存の変更があります。編集内容を破棄して${actionLabel}しますか？`,
    );
    if (!confirmed) {
      this.setStatus("未保存の変更があるため操作をキャンセルしました", "info");
      return false;
    }
    return true;
  }
  setStatus(message, kind = "info") {
    this.statusMessage = sanitizeSecretFromText(message, [this.token]);
    this.statusKind = kind;
  }
  setSiteThemeStatus(message, kind = "info") {
    this.siteThemeStatusMessage = sanitizeSecretFromText(message, [this.token]);
    this.siteThemeStatusKind = kind;
  }
  clearDraftTimer() {
    if (this.draftSaveTimer !== null) {
      clearTimeout(this.draftSaveTimer);
      this.draftSaveTimer = null;
    }
  }
  dispose() {
    this.clearDraftTimer();
    this.resolveDiscardConfirm(false);
  }
  hydrate(options) {
    const injectedRepo = {
      ...DEFAULT_REPO_CONFIG,
      ...this.repoConfig,
      ...options?.repoConfig,
    };
    this.repoConfig = this.client.loadRepoConfig(injectedRepo);
    const injectedTheme = {
      ...this.theme,
      ...options?.initialTheme,
    };
    this.theme = this.client.loadTheme(injectedTheme);
    if (options?.siteThemePath?.trim()) {
      this.setSiteThemePath(options.siteThemePath.trim());
    }
    if (
      options?.availableSiteThemes &&
      options.availableSiteThemes.length > 0
    ) {
      this.availableSiteThemes = [...options.availableSiteThemes];
    }
    this.storageMode = this.client.loadStorageMode();
    const savedToken = this.client.loadToken(this.storageMode);
    if (savedToken) {
      this.token = savedToken;
      this.isSaved = true;
    }
    this.pendingDraft = this.draftStorage.load();
    if (this.isSaved && this.hasRepoConfig) {
      this.fetchArticleList();
      this.fetchSiteThemeConfig();
    } else {
      this.activeTab = "settings";
    }
  }
  selectTab(tab) {
    this.activeTab = tab;
  }
  setStorageMode(mode) {
    this.storageMode = mode;
    this.client.saveStorageMode(mode);
    if (this.isSaved && this.token.trim()) {
      this.client.saveToken(this.token, mode);
    }
    this.setStatus(
      mode === "session"
        ? "トークン保存先を sessionStorage（タブ終了で消去）へ切り替えました"
        : "トークン保存先を localStorage へ切り替えました",
      "info",
    );
  }
  saveRepoSettings() {
    try {
      this.client.saveRepoConfig($state.snapshot(this.repoConfig));
      this.setStatus("リポジトリ設定を保存しました", "success");
    } catch (err) {
      this.setStatus(
        err instanceof Error
          ? err.message
          : "リポジトリ設定の保存に失敗しました",
        "error",
      );
    }
  }
  saveToken() {
    try {
      this.client.saveRepoConfig($state.snapshot(this.repoConfig));
      this.client.saveStorageMode(this.storageMode);
      this.client.saveToken(this.token, this.storageMode);
      this.isSaved = true;
      this.setStatus(
        "リポジトリ設定と GitHub トークンを保存しました",
        "success",
      );
    } catch (err) {
      this.setStatus(
        err instanceof Error ? err.message : "トークンの保存に失敗しました",
        "error",
      );
    }
  }
  clearToken() {
    this.client.clearToken();
    this.token = "";
    this.isSaved = false;
    this.connectionStatus = "idle";
    this.connectionMessage = "";
    this.articles = [];
    this.setStatus("保存されているトークンを削除しました", "info");
  }
  updateTheme(patch) {
    this.theme = {
      ...this.theme,
      ...patch,
    };
    this.client.saveTheme($state.snapshot(this.theme));
  }
  setSiteThemePath(nextPath) {
    const normalizedNext = nextPath.trim();
    const normalizedCurrent = this.siteThemePath.trim();
    const hasChanged =
      normalizedNext !== normalizedCurrent ||
      (this.loadedSiteThemePath !== undefined &&
        normalizedNext !== this.loadedSiteThemePath);
    this.siteThemePath = nextPath;
    if (hasChanged) {
      this.siteThemeSha = undefined;
      this.isSiteThemeDefault = true;
      this.loadedSiteThemePath = undefined;
    }
  }
  updateSiteTheme(patch) {
    this.siteTheme = {
      ...this.siteTheme,
      ...patch,
    };
  }
  updateSiteThemeLayout(patch) {
    this.siteTheme = {
      ...this.siteTheme,
      layout: {
        ...this.siteTheme.layout,
        ...patch,
      },
    };
  }
  async fetchSiteThemeConfig() {
    if (!this.isSaved || !this.hasRepoConfig) {
      this.setSiteThemeStatus(
        "公開サイトテーマ設定を読み込むにはリポジトリ設定とトークンが必要です",
        "error",
      );
      return;
    }
    const requestedPath = this.siteThemePath;
    const requestedTrimmed = requestedPath.trim();
    this.isLoadingSiteTheme = true;
    this.setSiteThemeStatus(
      `公開サイトテーマ設定 (${requestedPath}) を読み込んでいます...`,
      "info",
    );
    try {
      const result = await this.client.getSiteThemeConfig(
        $state.snapshot(this.repoConfig),
        this.token,
        requestedPath,
      );
      if (this.siteThemePath.trim() !== requestedTrimmed) {
        return;
      }
      if (result.ok && result.config) {
        this.siteTheme = result.config;
        this.siteThemeSha = result.sha;
        this.isSiteThemeDefault = result.isDefault === true;
        this.loadedSiteThemePath = result.sha
          ? (result.path || requestedTrimmed).trim()
          : undefined;
        this.setSiteThemeStatus(result.message, "info");
      } else {
        this.setSiteThemeStatus(result.message, "error");
      }
    } finally {
      this.isLoadingSiteTheme = false;
    }
  }
  async saveSiteThemeConfig() {
    if (!this.isSaved || !this.hasRepoConfig) {
      const msg =
        "公開サイトテーマ設定を保存するにはリポジトリ設定とトークンが必要です";
      this.setSiteThemeStatus(msg, "error");
      this.setStatus(msg, "error");
      return;
    }
    const targetPath = this.siteThemePath;
    const requestedTrimmed = targetPath.trim();
    this.isSavingSiteTheme = true;
    this.setSiteThemeStatus(
      `公開サイトテーマ設定 (${targetPath}) を GitHub へ保存しています...`,
      "info",
    );
    try {
      const snapshot = $state.snapshot(this.siteTheme);
      const result = await this.client.saveSiteThemeConfig(
        $state.snapshot(this.repoConfig),
        this.token,
        snapshot,
        {
          path: targetPath,
          sha: this.siteThemeSha,
          commitMessage: this.siteThemeCommitMessage || undefined,
        },
      );
      const kind = result.ok ? "success" : "error";
      this.setSiteThemeStatus(result.message, kind);
      this.setStatus(result.message, kind);
      if (result.ok && this.siteThemePath.trim() === requestedTrimmed) {
        if (result.sha) {
          this.siteThemeSha = result.sha;
        }
        this.isSiteThemeDefault = false;
        this.loadedSiteThemePath = (result.path || requestedTrimmed).trim();
        this.siteThemeCommitMessage = "";
      }
    } finally {
      this.isSavingSiteTheme = false;
    }
  }
  async testConnection() {
    this.isCheckingConnection = true;
    this.connectionMessage = "接続を確認しています...";
    try {
      const result = await this.client.verifyConnection(
        $state.snapshot(this.repoConfig),
        this.token,
      );
      const safeMessage = sanitizeSecretFromText(result.message, [this.token]);
      this.connectionStatus = result.ok ? "connected" : "error";
      this.connectionMessage = safeMessage;
      this.setStatus(safeMessage, result.ok ? "success" : "error");
      if (result.ok) {
        this.client.saveRepoConfig($state.snapshot(this.repoConfig));
        await Promise.all([
          this.fetchArticleList(),
          this.fetchSiteThemeConfig(),
        ]);
      }
    } finally {
      this.isCheckingConnection = false;
    }
  }
  async fetchArticleList() {
    if (!this.isSaved || !this.hasRepoConfig) {
      this.setStatus(
        "記事一覧を取得するにはリポジトリ設定とトークンが必要です",
        "error",
      );
      return;
    }
    this.isLoadingList = true;
    try {
      const result = await this.client.listArticles(
        $state.snapshot(this.repoConfig),
        this.token,
      );
      if (result.ok) {
        this.articles = result.items;
        this.setStatus(result.message, "info");
      } else {
        this.setStatus(result.message, "error");
      }
    } finally {
      this.isLoadingList = false;
    }
  }
  saveDraftNow() {
    this.clearDraftTimer();
    const saved = this.draftStorage.save(
      {
        editingSha: this.editingSha,
        editingPath: this.editingPath,
        slug: this.slug,
        title: this.title,
        date: this.date,
        updatedAt: this.updatedAt,
        description: this.description,
        category: this.category,
        tagsInput: this.tagsInput,
        draft: this.draft,
        cover: this.cover,
        author: this.author,
        body: this.body,
        commitMessage: this.commitMessage,
        extraFrontmatter: $state.snapshot(this.extraFrontmatter),
      },
      [this.token],
    );
    this.draftSavedAt = saved?.savedAt ?? "";
    if (saved) {
      this.pendingDraft = null;
    }
    return saved;
  }
  scheduleDraftAutoSave() {
    this.clearDraftTimer();
    if (this.draftAutoSaveDelayMs === 0) {
      this.saveDraftNow();
      return;
    }
    this.draftSaveTimer = setTimeout(() => {
      this.draftSaveTimer = null;
      this.saveDraftNow();
    }, this.draftAutoSaveDelayMs);
  }
  async restorePendingDraft(options) {
    const pending = this.pendingDraft ?? this.draftStorage.load();
    if (!pending) return false;
    if (!(await this.guardUnsavedChanges("下書きを復元", options?.force))) {
      return false;
    }
    this.clearDraftTimer();
    this.editingSha = pending.editingSha;
    this.editingPath = pending.editingPath;
    this.slug = pending.slug || "new-article";
    this.title = pending.title;
    this.date = pending.date || getTodayIsoDate();
    this.updatedAt = pending.updatedAt;
    this.description = pending.description;
    this.category = pending.category;
    this.tagsInput = pending.tagsInput;
    this.cover = pending.cover;
    this.author = pending.author;
    this.body = pending.body;
    this.commitMessage = pending.commitMessage;
    const extra = pending.extraFrontmatter
      ? extractExtraFrontmatter(pending.extraFrontmatter)
      : {};
    this.extraFrontmatter = extra;
    this.extraFrontmatterText = JSON.stringify(extra, null, 2);
    this.extraFrontmatterError = "";
    this.draft =
      pending.draft ||
      isDraftArticle({
        id: this.slug,
        data: { ...extra },
        body: this.body,
      });
    this.draftSavedAt = pending.savedAt;
    this.pendingDraft = null;
    this.activeTab = "editor";
    this.setStatus("保存されていた下書きを復元しました", "success");
    return true;
  }
  discardPendingDraft() {
    this.clearDraftTimer();
    this.draftStorage.clear();
    this.pendingDraft = null;
    this.draftSavedAt = "";
    this.setStatus("保存されていた下書きを破棄しました", "info");
  }
  updateExtraFrontmatterText(rawText) {
    this.extraFrontmatterText = rawText;
    const trimmed = rawText.trim();
    if (!trimmed) {
      this.extraFrontmatter = {};
      this.extraFrontmatterError = "";
      this.scheduleDraftAutoSave();
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        this.extraFrontmatterError =
          "拡張 frontmatter は JSON オブジェクト形式で記述してください";
        return;
      }
      const nextExtra = extractExtraFrontmatter(parsed);
      this.extraFrontmatter = nextExtra;
      if (
        !this.draft &&
        isDraftArticle({ id: this.slug, data: { ...nextExtra } })
      ) {
        this.draft = true;
      }
      this.extraFrontmatterError = "";
      this.scheduleDraftAutoSave();
    } catch {
      this.extraFrontmatterError =
        "拡張 frontmatter の JSON 構文が正しくありません";
    }
  }
  async startNewArticle(options) {
    if (!(await this.guardUnsavedChanges("新規記事を作成", options?.force))) {
      return false;
    }
    this.clearDraftTimer();
    this.editingSha = undefined;
    this.editingPath = undefined;
    this.slug = "new-article";
    this.title = "";
    this.date = getTodayIsoDate();
    this.updatedAt = "";
    this.description = "";
    this.category = "";
    this.tagsInput = "";
    this.draft = false;
    this.cover = "";
    this.author = "";
    this.body = "";
    this.commitMessage = "";
    this.extraFrontmatter = {};
    this.extraFrontmatterText = "{}";
    this.extraFrontmatterError = "";
    this.localDraftImages = [];
    this.markEditorClean();
    this.activeTab = "editor";
    this.setStatus("新規記事の作成モードに切り替えました", "info");
    return true;
  }
  async openArticle(summary, options) {
    if (
      !(await this.guardUnsavedChanges(
        `記事 (${summary.name}) を開く`,
        options?.force,
      ))
    ) {
      return false;
    }
    this.isLoadingArticle = true;
    this.setStatus(`記事 (${summary.name}) を読み込んでいます...`, "info");
    try {
      const result = await this.client.getArticle(
        $state.snapshot(this.repoConfig),
        this.token,
        summary.path,
      );
      if (!result.ok || !result.article) {
        this.setStatus(result.message, "error");
        return false;
      }
      const article = result.article;
      this.clearDraftTimer();
      this.editingSha = article.sha;
      this.editingPath = article.path;
      this.slug = article.slug;
      this.title =
        typeof article.data.title === "string" ? article.data.title : "";
      this.date = formatDateField(article.data.date) || getTodayIsoDate();
      this.updatedAt = formatDateField(article.data.updatedAt);
      this.description =
        typeof article.data.description === "string"
          ? article.data.description
          : "";
      this.category =
        typeof article.data.category === "string" ? article.data.category : "";
      this.tagsInput = Array.isArray(article.data.tags)
        ? article.data.tags.join(", ")
        : "";
      this.draft = isDraftArticle({
        id: article.slug,
        data: article.data,
        body: article.body,
      });
      this.cover =
        typeof article.data.cover === "string" ? article.data.cover : "";
      this.author =
        typeof article.data.author === "string" ? article.data.author : "";
      this.body = article.body;
      this.commitMessage = "";
      const extra = extractExtraFrontmatter(article.data);
      this.extraFrontmatter = extra;
      this.extraFrontmatterText = JSON.stringify(extra, null, 2);
      this.extraFrontmatterError = "";
      this.localDraftImages = [];
      this.markEditorClean();
      this.activeTab = "editor";
      this.setStatus(result.message, "success");
      return true;
    } finally {
      this.isLoadingArticle = false;
    }
  }
  requestDeleteArticle(summary) {
    this.deleteTarget = summary;
  }
  cancelDeleteArticle() {
    if (this.isDeleting) return;
    this.deleteTarget = null;
  }
  async confirmDeleteArticle() {
    const target = this.deleteTarget;
    if (!target || this.isDeleting) return;
    this.isDeleting = true;
    try {
      const result = await this.client.deleteArticle(
        $state.snapshot(this.repoConfig),
        this.token,
        target.path,
        target.sha,
      );
      this.setStatus(result.message, result.ok ? "success" : "error");
      if (result.ok) {
        if (this.editingPath === target.path) {
          this.editingSha = undefined;
          this.editingPath = undefined;
        }
        this.deleteTarget = null;
        await this.fetchArticleList();
      }
    } finally {
      this.isDeleting = false;
    }
  }
  insertSnippetAtCursor(snippet, selectionStart, selectionEnd, options) {
    const updated = insertMarkdownAtCursor(
      this.body,
      snippet,
      selectionStart,
      selectionEnd,
      options,
    );
    this.body = updated.body;
    this.scheduleDraftAutoSave();
    return updated.cursor;
  }
  async attachOrUploadImageFile(file, selectionStart, selectionEnd, options) {
    if (file.size === 0) {
      this.setStatus("空の画像ファイルは添付できません", "error");
      return null;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      this.setStatus(
        "画像ファイルサイズが上限（10 MB）を超えているため添付できません",
        "error",
      );
      return null;
    }
    this.pasteCounter += 1;
    const fileName = normalizeImageFileName(
      file.name,
      file.type,
      Boolean(options?.fromPaste),
      this.pasteCounter,
    );
    const alt = fileName.replace(/\.[^.]+$/, "");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength === 0) {
      this.setStatus("空の画像ファイルは添付できません", "error");
      return null;
    }
    if (bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
      this.setStatus(
        "画像ファイルサイズが上限（10 MB）を超えているため添付できません",
        "error",
      );
      return null;
    }
    if (this.isSaved && this.hasRepoConfig) {
      this.isUploadingImage = true;
      this.setStatus(`画像 (${fileName}) をアップロードしています...`, "info");
      try {
        const result = await this.client.uploadImage(
          $state.snapshot(this.repoConfig),
          this.token,
          fileName,
          bytes,
        );
        this.setStatus(result.message, result.ok ? "success" : "error");
        if (result.ok) {
          const snippet = `![${alt}](${result.markdownPath})`;
          return this.insertSnippetAtCursor(
            snippet,
            selectionStart,
            selectionEnd,
            { ensureNewlines: true },
          );
        }
        return null;
      } finally {
        this.isUploadingImage = false;
      }
    }
    const id = `local-${Date.now()}-${this.pasteCounter}`;
    const placeholderPath = `/__we-blog-draft-image__/${id}/${encodeURIComponent(fileName)}`;
    const mimeLower = file.type.toLowerCase();
    const previewUrl = SAFE_PREVIEW_IMAGE_MIMES.has(mimeLower)
      ? `data:${mimeLower};base64,${encodeBytesToBase64(bytes)}`
      : "";
    this.localDraftImages = [
      ...this.localDraftImages,
      {
        id,
        fileName,
        alt,
        mimeType: mimeLower || "application/octet-stream",
        size: bytes.byteLength,
        placeholderPath,
        previewUrl,
        bytes,
      },
    ];
    const snippet = `![${alt}](${placeholderPath})`;
    const nextCursor = this.insertSnippetAtCursor(
      snippet,
      selectionStart,
      selectionEnd,
      { ensureNewlines: true },
    );
    this.setStatus(
      `画像 (${fileName}) をローカル下書きに添付しました。GitHub 認証後に一括アップロードできます`,
      "info",
    );
    return nextCursor;
  }
  async uploadImageFile(file, selectionStart, selectionEnd) {
    return this.attachOrUploadImageFile(file, selectionStart, selectionEnd);
  }
  removeLocalDraftImage(id) {
    this.localDraftImages = this.localDraftImages.filter(
      (item) => item.id !== id,
    );
  }
  async uploadLocalDraftImages() {
    if (!this.isSaved || !this.hasRepoConfig) {
      this.setStatus(
        "画像を一括アップロードするにはリポジトリ設定とトークンを保存してください",
        "error",
      );
      return;
    }
    if (this.localDraftImages.length === 0) return;
    this.isUploadingImage = true;
    const remaining = [];
    let uploadedCount = 0;
    try {
      for (const item of this.localDraftImages) {
        const result = await this.client.uploadImage(
          $state.snapshot(this.repoConfig),
          this.token,
          item.fileName,
          item.bytes,
        );
        if (result.ok) {
          uploadedCount += 1;
          this.body = this.body
            .split(item.placeholderPath)
            .join(result.markdownPath);
          if (this.cover === item.placeholderPath) {
            this.cover = result.markdownPath;
          }
        } else {
          remaining.push(item);
          this.setStatus(result.message, "error");
        }
      }
      this.localDraftImages = remaining;
      if (uploadedCount > 0) {
        this.scheduleDraftAutoSave();
        this.setStatus(
          `${uploadedCount} 件のローカル下書き画像を GitHub へアップロードし本文を更新しました`,
          remaining.length === 0 ? "success" : "info",
        );
      }
    } finally {
      this.isUploadingImage = false;
    }
  }
  async submitArticle() {
    if (this.hasUnresolvedDraftImages) {
      this.setStatus(
        "本文またはカバー画像に未アップロードの仮画像パス（/__we-blog-draft-image__/）が残っています。先に「GitHub へ一括アップロード」を実行するか仮パスを削除してください",
        "error",
      );
      return;
    }
    if (!this.canSubmit) {
      this.setStatus(
        this.extraFrontmatterError
          ? this.extraFrontmatterError
          : "リポジトリ設定・トークン・ファイル名・タイトルを入力してください",
        "error",
      );
      return;
    }
    this.isSubmitting = true;
    this.setStatus("GitHub へ記事を送信しています...", "info");
    try {
      const result = await this.client.publishArticle(
        $state.snapshot(this.repoConfig),
        this.token,
        {
          slug: this.slug,
          path: this.isEditingExisting ? this.editingPath : undefined,
          title: this.title,
          date: this.date,
          mode: this.isEditingExisting ? "update" : "create",
          updatedAt: this.updatedAt || undefined,
          description: this.description || undefined,
          category: this.category || undefined,
          tags: this.parsedTags,
          draft: this.draft,
          cover: this.cover || undefined,
          author: this.author || undefined,
          extraFrontmatter: $state.snapshot(this.extraFrontmatter),
          body: this.body,
          sha: this.editingSha,
          commitMessage: this.commitMessage || undefined,
        },
      );
      this.setStatus(result.message, result.ok ? "success" : "error");
      if (result.ok) {
        if (result.sha) {
          this.editingSha = result.sha;
        }
        this.editingPath = result.path;
        this.commitMessage = "";
        this.clearDraftTimer();
        this.draftStorage.clear();
        this.pendingDraft = null;
        this.draftSavedAt = "";
        this.markEditorClean();
        await this.fetchArticleList();
      }
    } finally {
      this.isSubmitting = false;
    }
  }
}
