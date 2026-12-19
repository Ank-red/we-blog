import { isDraftArticle } from "../core/blogArticle.js";
import {
  DEFAULT_DRAFT_STORAGE_KEY,
  WeBlogDraftStorage,
} from "../core/draftStorage.js";
import {
  DEFAULT_SITE_THEME_PATH,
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
import { createDefaultSiteThemeConfig } from "../core/themeEngine.js";
import {
  createLocalDraftImage,
  DEFAULT_CMS_THEME,
  DEFAULT_REPO_CONFIG,
  DEFAULT_THEME_CHOICES,
  DRAFT_IMAGE_PLACEHOLDER_PREFIX,
  filterCmsArticles,
  getTodayIsoDate,
  mapArticleToFormFields,
  parseExtraFrontmatterText,
  parseTagsInput,
  readValidatedImageFile,
} from "./cmsStateHelpers.js";

export { DRAFT_IMAGE_PLACEHOLDER_PREFIX };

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
  parsedTags = $derived(parseTagsInput(this.tagsInput));
  filteredArticles = $derived(filterCmsArticles(this.articles, this.listQuery));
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
      this.repoConfig = { ...DEFAULT_REPO_CONFIG, ...options.repoConfig };
    }
    this.theme = { ...DEFAULT_CMS_THEME, ...options?.initialTheme };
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
    if (force || !this.hasUnsavedChanges) return true;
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
  applyEditorFields(fields) {
    this.slug = fields.slug;
    this.title = fields.title;
    this.date = fields.date;
    this.updatedAt = fields.updatedAt;
    this.description = fields.description;
    this.category = fields.category;
    this.tagsInput = fields.tagsInput;
    this.draft = fields.draft;
    this.cover = fields.cover;
    this.author = fields.author;
    this.body = fields.body;
    this.extraFrontmatter = fields.extraFrontmatter;
    this.extraFrontmatterText = fields.extraFrontmatterText;
    this.extraFrontmatterError = "";
  }
  dispose() {
    this.clearDraftTimer();
    this.resolveDiscardConfirm(false);
  }
  hydrate(options) {
    this.repoConfig = this.client.loadRepoConfig({
      ...DEFAULT_REPO_CONFIG,
      ...this.repoConfig,
      ...options?.repoConfig,
    });
    this.theme = this.client.loadTheme({
      ...this.theme,
      ...options?.initialTheme,
    });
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
    this.theme = { ...this.theme, ...patch };
    this.client.saveTheme($state.snapshot(this.theme));
  }
  setSiteThemePath(nextPath) {
    const normalizedNext = nextPath.trim();
    const hasChanged =
      normalizedNext !== this.siteThemePath.trim() ||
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
    this.siteTheme = { ...this.siteTheme, ...patch };
  }
  updateSiteThemeLayout(patch) {
    this.siteTheme = {
      ...this.siteTheme,
      layout: { ...this.siteTheme.layout, ...patch },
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
      if (this.siteThemePath.trim() !== requestedTrimmed) return;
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
      const result = await this.client.saveSiteThemeConfig(
        $state.snapshot(this.repoConfig),
        this.token,
        $state.snapshot(this.siteTheme),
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
        if (result.sha) this.siteThemeSha = result.sha;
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
    if (saved) this.pendingDraft = null;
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
    this.commitMessage = pending.commitMessage;
    const extra = pending.extraFrontmatter
      ? extractExtraFrontmatter(pending.extraFrontmatter)
      : {};
    const slug = pending.slug || "new-article";
    this.applyEditorFields({
      slug,
      title: pending.title,
      date: pending.date || getTodayIsoDate(),
      updatedAt: pending.updatedAt,
      description: pending.description,
      category: pending.category,
      tagsInput: pending.tagsInput,
      draft:
        pending.draft ||
        isDraftArticle({ id: slug, data: { ...extra }, body: pending.body }),
      cover: pending.cover,
      author: pending.author,
      body: pending.body,
      extraFrontmatter: extra,
      extraFrontmatterText: JSON.stringify(extra, null, 2),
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
    const parsed = parseExtraFrontmatterText(rawText, this.slug);
    if (!parsed.ok) {
      this.extraFrontmatterError = parsed.message;
      return;
    }
    this.extraFrontmatter = parsed.extra;
    if (!this.draft && parsed.shouldForceDraft) {
      this.draft = true;
    }
    this.extraFrontmatterError = "";
    this.scheduleDraftAutoSave();
  }
  async startNewArticle(options) {
    if (!(await this.guardUnsavedChanges("新規記事を作成", options?.force))) {
      return false;
    }
    this.clearDraftTimer();
    this.editingSha = undefined;
    this.editingPath = undefined;
    this.commitMessage = "";
    this.applyEditorFields({
      slug: "new-article",
      title: "",
      date: getTodayIsoDate(),
      updatedAt: "",
      description: "",
      category: "",
      tagsInput: "",
      draft: false,
      cover: "",
      author: "",
      body: "",
      extraFrontmatter: {},
      extraFrontmatterText: "{}",
    });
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
      this.clearDraftTimer();
      this.editingSha = result.article.sha;
      this.editingPath = result.article.path;
      this.commitMessage = "";
      this.applyEditorFields(mapArticleToFormFields(result.article));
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
    this.pasteCounter += 1;
    const loaded = await readValidatedImageFile(
      file,
      Boolean(options?.fromPaste),
      this.pasteCounter,
    );
    if (!loaded.ok) {
      this.setStatus(loaded.message, "error");
      return null;
    }
    if (this.isSaved && this.hasRepoConfig) {
      this.isUploadingImage = true;
      this.setStatus(
        `画像 (${loaded.fileName}) をアップロードしています...`,
        "info",
      );
      try {
        const result = await this.client.uploadImage(
          $state.snapshot(this.repoConfig),
          this.token,
          loaded.fileName,
          loaded.bytes,
        );
        this.setStatus(result.message, result.ok ? "success" : "error");
        if (result.ok) {
          return this.insertSnippetAtCursor(
            `![${loaded.alt}](${result.markdownPath})`,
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
    const draftImg = createLocalDraftImage(
      loaded.fileName,
      file.type,
      loaded.bytes,
      this.pasteCounter,
    );
    this.localDraftImages = [...this.localDraftImages, draftImg];
    const nextCursor = this.insertSnippetAtCursor(
      `![${draftImg.alt}](${draftImg.placeholderPath})`,
      selectionStart,
      selectionEnd,
      { ensureNewlines: true },
    );
    this.setStatus(
      `画像 (${draftImg.fileName}) をローカル下書きに添付しました。GitHub 認証後に一括アップロードできます`,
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
        this.extraFrontmatterError ||
          "リポジトリ設定・トークン・ファイル名・タイトルを入力してください",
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
        if (result.sha) this.editingSha = result.sha;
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
