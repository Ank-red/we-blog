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
  insertMarkdownAtCursor,
  renderSafeMarkdownPreview,
} from "../core/markdown.js";
import { createDefaultSiteThemeConfig } from "../core/themeEngine.js";
import {
  attachOrUploadImageFileAction,
  confirmDeleteArticleAction,
  fetchArticleListAction,
  fetchSiteThemeConfigAction,
  openArticleAction,
  saveSiteThemeConfigAction,
  submitArticleAction,
  testConnectionAction,
  uploadLocalDraftImagesAction,
} from "./cmsStateActions.js";
import {
  createEmptyEditorFields,
  DEFAULT_CMS_THEME,
  DEFAULT_REPO_CONFIG,
  DEFAULT_THEME_CHOICES,
  DRAFT_IMAGE_PLACEHOLDER_PREFIX,
  filterCmsArticles,
  getTodayIsoDate,
  mapArticleToFormFields,
  mapDraftToFormFields,
  parseExtraFrontmatterText,
  parseTagsInput,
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
  getSiteThemeDeps() {
    return {
      client: this.client,
      getRepoConfig: () => $state.snapshot(this.repoConfig),
      getSiteTheme: () => $state.snapshot(this.siteTheme),
      setLoadedPath: (v) => {
        this.loadedSiteThemePath = v;
      },
      setStatus: (m, k) => this.setStatus(m, k),
      setSiteThemeStatus: (m, k) => this.setSiteThemeStatus(m, k),
    };
  }
  getImageDeps() {
    return {
      client: this.client,
      getRepoConfig: () => $state.snapshot(this.repoConfig),
      nextPasteCounter: () => ++this.pasteCounter,
      setStatus: (m, k) => this.setStatus(m, k),
      scheduleDraftAutoSave: () => this.scheduleDraftAutoSave(),
      insertSnippetAtCursor: (s, a, b, o) =>
        this.insertSnippetAtCursor(s, a, b, o),
    };
  }
  getArticleDeps() {
    return {
      client: this.client,
      getRepoConfig: () => $state.snapshot(this.repoConfig),
      getExtraFrontmatter: () => $state.snapshot(this.extraFrontmatter),
      setStatus: (m, k) => this.setStatus(m, k),
      fetchSiteThemeConfig: () => this.fetchSiteThemeConfig(),
      onArticleLoaded: (article) => {
        this.clearDraftTimer();
        this.editingSha = article.sha;
        this.editingPath = article.path;
        this.commitMessage = "";
        this.applyEditorFields(mapArticleToFormFields(article));
        this.localDraftImages = [];
        this.markEditorClean();
        this.activeTab = "editor";
      },
      onArticlePublished: (path, sha) => {
        if (sha) this.editingSha = sha;
        this.editingPath = path;
        this.commitMessage = "";
        this.clearDraftTimer();
        this.draftStorage.clear();
        this.pendingDraft = null;
        this.draftSavedAt = "";
        this.markEditorClean();
      },
    };
  }
  async fetchSiteThemeConfig() {
    await fetchSiteThemeConfigAction(this, this.getSiteThemeDeps());
  }
  async saveSiteThemeConfig() {
    await saveSiteThemeConfigAction(this, this.getSiteThemeDeps());
  }
  async testConnection() {
    await testConnectionAction(this, this.getArticleDeps());
  }
  async fetchArticleList() {
    await fetchArticleListAction(this, this.getArticleDeps());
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
    this.applyEditorFields(mapDraftToFormFields(pending));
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
    this.applyEditorFields(createEmptyEditorFields());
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
    return openArticleAction(this, this.getArticleDeps(), summary);
  }
  requestDeleteArticle(summary) {
    this.deleteTarget = summary;
  }
  cancelDeleteArticle() {
    if (this.isDeleting) return;
    this.deleteTarget = null;
  }
  async confirmDeleteArticle() {
    await confirmDeleteArticleAction(this, this.getArticleDeps());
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
    return attachOrUploadImageFileAction(
      this,
      this.getImageDeps(),
      file,
      selectionStart,
      selectionEnd,
      options,
    );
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
    await uploadLocalDraftImagesAction(this, this.getImageDeps());
  }
  async submitArticle() {
    await submitArticleAction(this, this.getArticleDeps());
  }
}
