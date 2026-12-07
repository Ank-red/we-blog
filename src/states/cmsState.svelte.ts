import {
  DEFAULT_SITE_THEME_PATH,
  WeBlogGithubClient,
} from "../core/githubClient.ts";
import {
  estimateReadingTimeMinutes,
  extractExcerpt,
  renderSafeMarkdownPreview,
} from "../core/markdown.ts";
import {
  createDefaultSiteThemeConfig,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
} from "../core/themeEngine.ts";
import type {
  WeBlogCmsArticleSummary,
  WeBlogCmsThemeConfig,
  WeBlogRepoConfig,
  WeBlogSiteThemeConfig,
  WeBlogSiteThemeLayoutConfig,
  WeBlogStorageMode,
  WeBlogThemeMode,
  WeBlogThemePreset,
  WeBlogUraraThemeOptions,
} from "../core/types.ts";

/** CMS 管理画面のタブ識別子 */
export type CmsTabId = "articles" | "editor" | "settings";

/** CMS 設定画面で選択候補として表示する公開サイトテーマ項目 */
export interface CmsSiteThemeChoice {
  id: string;
  name: string;
}

const DEFAULT_CMS_THEME: WeBlogCmsThemeConfig = {
  mode: "auto",
  preset: "beercss",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  customCss: "",
};

const DEFAULT_THEME_CHOICES: CmsSiteThemeChoice[] = [
  { id: DEFAULT_SITE_THEME_ID, name: "BeerCSS Default（内蔵デフォルト）" },
];

const DEFAULT_REPO_CONFIG: WeBlogRepoConfig = {
  owner: "",
  repo: "",
  branch: "prime",
  contentDir: "content/article",
  assetsDir: "public/images",
};

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatDateField(value: string | Date | undefined): string {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? value.toISOString().slice(0, 10)
      : "";
  }
  return value.trim();
}

/**
 * We-Blog 軽量ブラウザ CMS のリアクティブ状態管理（Svelte 5 Runes）
 */
export class CmsDashboardState {
  activeTab = $state<CmsTabId>("articles");

  // 認証・設定
  token = $state("");
  isSaved = $state(false);
  storageMode = $state<WeBlogStorageMode>("local");
  repoConfig = $state<WeBlogRepoConfig>({ ...DEFAULT_REPO_CONFIG });

  // 管理画面専用テーマ設定（このブラウザのみ保存）
  theme = $state<WeBlogCmsThemeConfig>({ ...DEFAULT_CMS_THEME });
  resolvedMode = $state<"light" | "dark">("light");

  // 公開サイト専用テーマ設定（GitHub リポジトリ内 JSON に保存）
  siteTheme = $state<WeBlogSiteThemeConfig>(createDefaultSiteThemeConfig());
  siteThemePath = $state(DEFAULT_SITE_THEME_PATH);
  siteThemeSha = $state<string | undefined>(undefined);
  isSiteThemeDefault = $state(true);
  isLoadingSiteTheme = $state(false);
  isSavingSiteTheme = $state(false);
  siteThemeStatusMessage = $state("");
  siteThemeStatusKind = $state<"info" | "success" | "error">("info");
  siteThemeCommitMessage = $state("");
  availableSiteThemes = $state<CmsSiteThemeChoice[]>([
    ...DEFAULT_THEME_CHOICES,
  ]);

  // ステータス・接続確認
  statusMessage = $state("");
  statusKind = $state<"info" | "success" | "error">("info");
  isCheckingConnection = $state(false);
  connectionStatus = $state<"idle" | "connected" | "error">("idle");
  connectionMessage = $state("");

  // 記事一覧・検索・削除確認モーダル
  articles = $state<WeBlogCmsArticleSummary[]>([]);
  isLoadingList = $state(false);
  listQuery = $state("");
  deleteTarget = $state<WeBlogCmsArticleSummary | null>(null);
  isDeleting = $state(false);

  // エディタ状態
  editingSha = $state<string | undefined>(undefined);
  editingPath = $state<string | undefined>(undefined);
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
  showPreview = $state(true);
  isLoadingArticle = $state(false);
  isSubmitting = $state(false);
  isUploadingImage = $state(false);

  readonly parsedTags = $derived.by(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const part of this.tagsInput.split(/[,、]/)) {
      const cleaned = part.trim();
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      list.push(cleaned);
    }
    return list;
  });

  readonly filteredArticles = $derived.by(() => {
    const query = this.listQuery.trim().toLowerCase();
    if (!query) return this.articles;
    return this.articles.filter(
      (item) =>
        item.slug.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.path.toLowerCase().includes(query),
    );
  });

  readonly previewHtml = $derived(renderSafeMarkdownPreview(this.body));
  readonly readingTimeMinutes = $derived(estimateReadingTimeMinutes(this.body));
  readonly autoExcerpt = $derived(extractExcerpt(this.body, 100));
  readonly isEditingExisting = $derived(Boolean(this.editingSha));

  readonly hasRepoConfig = $derived(
    this.repoConfig.owner.trim().length > 0 &&
      this.repoConfig.repo.trim().length > 0,
  );

  readonly canSubmit = $derived(
    this.isSaved &&
      !this.isSubmitting &&
      this.hasRepoConfig &&
      this.slug.trim().length > 0 &&
      this.title.trim().length > 0,
  );

  private readonly client: WeBlogGithubClient;

  constructor(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogCmsThemeConfig>;
    siteThemePath?: string;
    availableSiteThemes?: readonly CmsSiteThemeChoice[];
    client?: WeBlogGithubClient;
  }) {
    this.client = options?.client ?? new WeBlogGithubClient();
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
      this.siteThemePath = options.siteThemePath.trim();
    }
    if (
      options?.availableSiteThemes &&
      options.availableSiteThemes.length > 0
    ) {
      this.availableSiteThemes = [...options.availableSiteThemes];
    }
  }

  private setStatus(
    message: string,
    kind: "info" | "success" | "error" = "info",
  ): void {
    this.statusMessage = message;
    this.statusKind = kind;
  }

  private setSiteThemeStatus(
    message: string,
    kind: "info" | "success" | "error" = "info",
  ): void {
    this.siteThemeStatusMessage = message;
    this.siteThemeStatusKind = kind;
  }

  /** 親コンポーネントから注入された初期設定を反映し、ブラウザ側ストレージから復元する */
  hydrate(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogCmsThemeConfig>;
    siteThemePath?: string;
    availableSiteThemes?: readonly CmsSiteThemeChoice[];
  }): void {
    const injectedRepo: WeBlogRepoConfig = {
      ...DEFAULT_REPO_CONFIG,
      ...this.repoConfig,
      ...options?.repoConfig,
    };
    this.repoConfig = this.client.loadRepoConfig(injectedRepo);

    const injectedTheme: WeBlogCmsThemeConfig = {
      ...this.theme,
      ...options?.initialTheme,
    };
    this.theme = this.client.loadTheme(injectedTheme);

    if (options?.siteThemePath?.trim()) {
      this.siteThemePath = options.siteThemePath.trim();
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

    if (this.isSaved && this.hasRepoConfig) {
      void this.fetchArticleList();
      void this.fetchSiteThemeConfig();
    } else {
      this.activeTab = "settings";
    }
  }

  /** タブを切り替える */
  selectTab(tab: CmsTabId): void {
    this.activeTab = tab;
  }

  /** ストレージ保存先モードを切り替える */
  setStorageMode(mode: WeBlogStorageMode): void {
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

  /** リポジトリ設定を永続化する */
  saveRepoSettings(): void {
    this.client.saveRepoConfig(this.repoConfig);
    this.setStatus("リポジトリ設定を保存しました", "success");
  }

  /** PAT とリポジトリ設定を保存する */
  saveToken(): void {
    try {
      this.client.saveRepoConfig(this.repoConfig);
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

  /** 保存済み PAT を削除する */
  clearToken(): void {
    this.client.clearToken();
    this.token = "";
    this.isSaved = false;
    this.connectionStatus = "idle";
    this.connectionMessage = "";
    this.articles = [];
    this.setStatus("保存されているトークンを削除しました", "info");
  }

  /** 管理画面テーマ設定を更新・永続化する（このブラウザのみ） */
  updateTheme(patch: {
    mode?: WeBlogThemeMode;
    preset?: WeBlogThemePreset;
    primaryColor?: string;
    customCss?: string;
  }): void {
    this.theme = {
      ...this.theme,
      ...patch,
    };
    this.client.saveTheme(this.theme);
  }

  /** 公開サイトテーマ設定（基本項目）をローカル編集状態へ反映する */
  updateSiteTheme(
    patch: Partial<Omit<WeBlogSiteThemeConfig, "layout" | "urara">>,
  ): void {
    this.siteTheme = {
      ...this.siteTheme,
      ...patch,
    };
  }

  /** 公開サイトテーマ設定のレイアウト表示項目を更新する */
  updateSiteThemeLayout(patch: Partial<WeBlogSiteThemeLayoutConfig>): void {
    this.siteTheme = {
      ...this.siteTheme,
      layout: {
        ...this.siteTheme.layout,
        ...patch,
      },
    };
  }

  /** 公開サイトテーマ設定の Urara 互換項目を更新する */
  updateSiteThemeUrara(patch: Partial<WeBlogUraraThemeOptions>): void {
    this.siteTheme = {
      ...this.siteTheme,
      urara: {
        ...(this.siteTheme.urara ?? {}),
        ...patch,
      },
    };
  }

  /** リポジトリから公開サイトテーマ設定 JSON を読み込む */
  async fetchSiteThemeConfig(): Promise<void> {
    if (!this.isSaved || !this.hasRepoConfig) {
      this.setSiteThemeStatus(
        "公開サイトテーマ設定を読み込むにはリポジトリ設定とトークンが必要です",
        "error",
      );
      return;
    }
    this.isLoadingSiteTheme = true;
    this.setSiteThemeStatus(
      `公開サイトテーマ設定 (${this.siteThemePath}) を読み込んでいます...`,
      "info",
    );
    try {
      const result = await this.client.getSiteThemeConfig(
        this.repoConfig,
        this.token,
        this.siteThemePath,
      );
      if (result.ok && result.config) {
        this.siteTheme = result.config;
        this.siteThemeSha = result.sha;
        this.isSiteThemeDefault = result.isDefault === true;
        this.setSiteThemeStatus(result.message, "info");
      } else {
        this.setSiteThemeStatus(result.message, "error");
      }
    } finally {
      this.isLoadingSiteTheme = false;
    }
  }

  /** 公開サイトテーマ設定 JSON をリポジトリへ保存する */
  async saveSiteThemeConfig(): Promise<void> {
    if (!this.isSaved || !this.hasRepoConfig) {
      const msg =
        "公開サイトテーマ設定を保存するにはリポジトリ設定とトークンが必要です";
      this.setSiteThemeStatus(msg, "error");
      this.setStatus(msg, "error");
      return;
    }
    this.isSavingSiteTheme = true;
    this.setSiteThemeStatus(
      `公開サイトテーマ設定 (${this.siteThemePath}) を GitHub へ保存しています...`,
      "info",
    );
    try {
      const snapshot = $state.snapshot(this.siteTheme);
      const result = await this.client.saveSiteThemeConfig(
        this.repoConfig,
        this.token,
        snapshot,
        {
          path: this.siteThemePath,
          sha: this.siteThemeSha,
          commitMessage: this.siteThemeCommitMessage || undefined,
        },
      );
      const kind = result.ok ? "success" : "error";
      this.setSiteThemeStatus(result.message, kind);
      this.setStatus(result.message, kind);
      if (result.ok) {
        if (result.sha) {
          this.siteThemeSha = result.sha;
        }
        this.isSiteThemeDefault = false;
        this.siteThemeCommitMessage = "";
      }
    } finally {
      this.isSavingSiteTheme = false;
    }
  }

  /** 対象リポジトリへの接続・認証テストを実行する */
  async testConnection(): Promise<void> {
    this.isCheckingConnection = true;
    this.connectionMessage = "接続を確認しています...";
    try {
      const result = await this.client.verifyConnection(
        this.repoConfig,
        this.token,
      );
      this.connectionStatus = result.ok ? "connected" : "error";
      this.connectionMessage = result.message;
      this.setStatus(result.message, result.ok ? "success" : "error");
      if (result.ok) {
        this.client.saveRepoConfig(this.repoConfig);
        await Promise.all([
          this.fetchArticleList(),
          this.fetchSiteThemeConfig(),
        ]);
      }
    } finally {
      this.isCheckingConnection = false;
    }
  }

  /** リポジトリの記事一覧を取得する */
  async fetchArticleList(): Promise<void> {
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
        this.repoConfig,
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

  /** 新規記事作成状態へエディタを初期化する */
  startNewArticle(): void {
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
    this.activeTab = "editor";
    this.setStatus("新規記事の作成モードに切り替えました", "info");
  }

  /** 既存記事を読み込んで編集モードで開く */
  async openArticle(summary: WeBlogCmsArticleSummary): Promise<void> {
    this.isLoadingArticle = true;
    this.setStatus(`記事 (${summary.name}) を読み込んでいます...`, "info");
    try {
      const result = await this.client.getArticle(
        this.repoConfig,
        this.token,
        summary.path,
      );
      if (!result.ok || !result.article) {
        this.setStatus(result.message, "error");
        return;
      }

      const article = result.article;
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
      this.draft = article.data.draft === true;
      this.cover =
        typeof article.data.cover === "string" ? article.data.cover : "";
      this.author =
        typeof article.data.author === "string" ? article.data.author : "";
      this.body = article.body;
      this.commitMessage = "";
      this.activeTab = "editor";
      this.setStatus(result.message, "success");
    } finally {
      this.isLoadingArticle = false;
    }
  }

  /** 削除確認モーダルを開く */
  requestDeleteArticle(summary: WeBlogCmsArticleSummary): void {
    this.deleteTarget = summary;
  }

  /** 削除確認モーダルを閉じる */
  cancelDeleteArticle(): void {
    if (this.isDeleting) return;
    this.deleteTarget = null;
  }

  /** 選択中の記事を削除する */
  async confirmDeleteArticle(): Promise<void> {
    const target = this.deleteTarget;
    if (!target || this.isDeleting) return;
    this.isDeleting = true;
    try {
      const result = await this.client.deleteArticle(
        this.repoConfig,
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

  /** 画像ファイルをリポジトリへアップロードし本文へ Markdown 記法を追記する */
  async uploadImageFile(file: File): Promise<void> {
    if (!this.isSaved || !this.hasRepoConfig) {
      this.setStatus(
        "画像アップロード前に設定とトークンを保存してください",
        "error",
      );
      return;
    }
    this.isUploadingImage = true;
    this.setStatus(`画像 (${file.name}) をアップロードしています...`, "info");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await this.client.uploadImage(
        this.repoConfig,
        this.token,
        file.name,
        bytes,
        this.repoConfig.assetsDir,
      );
      this.setStatus(result.message, result.ok ? "success" : "error");
      if (result.ok) {
        const alt = file.name.replace(/\.[^.]+$/, "");
        const snippet = `![${alt}](${result.markdownPath})`;
        this.body = this.body.trimEnd()
          ? `${this.body.trimEnd()}\n\n${snippet}\n`
          : `${snippet}\n`;
      }
    } finally {
      this.isUploadingImage = false;
    }
  }

  /** GitHub Contents API へ記事を作成（または SHA 指定で上書き更新）する */
  async submitArticle(): Promise<void> {
    if (!this.canSubmit) {
      this.setStatus(
        "リポジトリ設定・トークン・ファイル名・タイトルを入力してください",
        "error",
      );
      return;
    }
    this.isSubmitting = true;
    this.setStatus("GitHub へ記事を送信しています...", "info");
    try {
      const result = await this.client.publishArticle(
        this.repoConfig,
        this.token,
        {
          slug: this.slug,
          title: this.title,
          date: this.date,
          updatedAt: this.updatedAt || undefined,
          description: this.description || undefined,
          category: this.category || undefined,
          tags: this.parsedTags,
          draft: this.draft,
          cover: this.cover || undefined,
          author: this.author || undefined,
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
        await this.fetchArticleList();
      }
    } finally {
      this.isSubmitting = false;
    }
  }
}
