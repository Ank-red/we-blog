import { WeBlogDraftStorage } from "../core/draftStorage.js";
import { WeBlogGithubClient } from "../core/githubClient.js";
import type {
  WeBlogCmsArticleSummary,
  WeBlogCmsDraft,
  WeBlogCmsThemeConfig,
  WeBlogLocalDraftImage,
  WeBlogRepoConfig,
  WeBlogSiteThemeConfig,
  WeBlogSiteThemeLayoutConfig,
  WeBlogStorageMode,
  WeBlogThemeMode,
  WeBlogThemePreset,
} from "../core/types.js";
/** CMS 管理画面のタブ識別子 */
export type CmsTabId = "articles" | "editor" | "settings";
/** CMS 設定画面で選択候補として表示する公開サイトテーマ項目 */
export interface CmsSiteThemeChoice {
  id: string;
  name: string;
}
/** 未アップロード仮画像のプレースホルダパスプレフィックス */
export declare const DRAFT_IMAGE_PLACEHOLDER_PREFIX =
  "/__we-blog-draft-image__/";
/**
 * We-Blog 軽量ブラウザ CMS のリアクティブ状態管理（Svelte 5 Runes）
 */
export declare class CmsDashboardState {
  activeTab: CmsTabId;
  token: string;
  isSaved: boolean;
  storageMode: WeBlogStorageMode;
  repoConfig: WeBlogRepoConfig;
  theme: WeBlogCmsThemeConfig;
  resolvedMode: "light" | "dark";
  siteTheme: WeBlogSiteThemeConfig;
  siteThemePath: string;
  siteThemeSha: string | undefined;
  isSiteThemeDefault: boolean;
  isLoadingSiteTheme: boolean;
  isSavingSiteTheme: boolean;
  siteThemeStatusMessage: string;
  siteThemeStatusKind: "info" | "success" | "error";
  siteThemeCommitMessage: string;
  availableSiteThemes: CmsSiteThemeChoice[];
  statusMessage: string;
  statusKind: "info" | "success" | "error";
  isCheckingConnection: boolean;
  connectionStatus: "error" | "idle" | "connected";
  connectionMessage: string;
  articles: WeBlogCmsArticleSummary[];
  isLoadingList: boolean;
  listQuery: string;
  deleteTarget: WeBlogCmsArticleSummary | null;
  isDeleting: boolean;
  /** 未保存の変更を破棄してよいかを尋ねる確認ダイアログの内容（閉じているときは null） */
  discardConfirm: {
    message: string;
  } | null;
  editingSha: string | undefined;
  editingPath: string | undefined;
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  tagsInput: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  commitMessage: string;
  extraFrontmatter: Record<string, unknown>;
  extraFrontmatterText: string;
  extraFrontmatterError: string;
  showPreview: boolean;
  isLoadingArticle: boolean;
  isSubmitting: boolean;
  isUploadingImage: boolean;
  isDraggingOverEditor: boolean;
  pendingDraft: WeBlogCmsDraft | null;
  draftSavedAt: string;
  localDraftImages: WeBlogLocalDraftImage[];
  readonly parsedTags: string[];
  readonly filteredArticles: WeBlogCmsArticleSummary[];
  readonly localAssetUrlMap: Record<string, string>;
  readonly previewHtml: string;
  readonly readingTimeMinutes: number;
  readonly autoExcerpt: string;
  readonly isEditingExisting: boolean;
  readonly hasPendingDraft: boolean;
  readonly extraFrontmatterCount: number;
  readonly hasRepoConfig: boolean;
  readonly hasUnresolvedDraftImages: boolean;
  private savedEditorSnapshot;
  readonly hasUnsavedChanges: boolean;
  readonly canSubmit: boolean;
  private readonly client;
  private readonly draftStorage;
  private readonly draftAutoSaveDelayMs;
  private readonly confirmDiscardFn;
  private discardConfirmResolver;
  private draftSaveTimer;
  private pasteCounter;
  private loadedSiteThemePath;
  constructor(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogCmsThemeConfig>;
    siteThemePath?: string;
    availableSiteThemes?: readonly CmsSiteThemeChoice[];
    client?: WeBlogGithubClient;
    draftStorage?: WeBlogDraftStorage;
    draftAutoSaveDelayMs?: number;
    /** 破棄確認の差し替え（未指定時は画面内の確認ダイアログで尋ねる） */
    confirmDiscard?: (message: string) => boolean | Promise<boolean>;
  });
  /** エディタ上の編集対象フィールドをスナップショット文字列化する */
  private computeEditorSnapshot;
  /** 現在のエディタ内容を保存済み基準として記録する */
  private markEditorClean;
  /** 画面内の確認ダイアログを開き、利用者の選択（破棄する / キャンセル）を待つ */
  private askDiscardConfirm;
  /**
   * 破棄確認ダイアログの選択結果を確定して閉じる。
   * @param confirmed 破棄して続行する場合は `true`
   */
  resolveDiscardConfirm(confirmed: boolean): void;
  /** 未保存変更がある場合に破棄確認を行い、キャンセル時は false を返す */
  private guardUnsavedChanges;
  private setStatus;
  private setSiteThemeStatus;
  private clearDraftTimer;
  /** コンポーネント破棄時などに未発火の自動保存タイマーを解放する */
  dispose(): void;
  /** 親コンポーネントから注入された初期設定を反映し、ブラウザ側ストレージから復元する */
  hydrate(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogCmsThemeConfig>;
    siteThemePath?: string;
    availableSiteThemes?: readonly CmsSiteThemeChoice[];
  }): void;
  /** タブを切り替える */
  selectTab(tab: CmsTabId): void;
  /** ストレージ保存先モードを切り替える */
  setStorageMode(mode: WeBlogStorageMode): void;
  /** リポジトリ設定を永続化する */
  saveRepoSettings(): void;
  /** PAT とリポジトリ設定を保存する */
  saveToken(): void;
  /** 保存済み PAT を削除する */
  clearToken(): void;
  /** 管理画面テーマ設定を更新・永続化する（このブラウザのみ） */
  updateTheme(patch: {
    mode?: WeBlogThemeMode;
    preset?: WeBlogThemePreset;
    primaryColor?: string;
    customCss?: string;
  }): void;
  /** 公開サイトテーマ設定ファイルの保存先パスを更新する（別パス変更時は旧 SHA を即時リセット） */
  setSiteThemePath(nextPath: string): void;
  /** 公開サイトテーマ設定（基本項目）をローカル編集状態へ反映する */
  updateSiteTheme(patch: Partial<Omit<WeBlogSiteThemeConfig, "layout">>): void;
  /** 公開サイトテーマ設定のレイアウト表示項目を更新する */
  updateSiteThemeLayout(patch: Partial<WeBlogSiteThemeLayoutConfig>): void;
  /** リポジトリから公開サイトテーマ設定 JSON を読み込む */
  fetchSiteThemeConfig(): Promise<void>;
  /** 公開サイトテーマ設定 JSON をリポジトリへ保存する */
  saveSiteThemeConfig(): Promise<void>;
  /** 対象リポジトリへの接続・認証テストを実行する */
  testConnection(): Promise<void>;
  /** リポジトリの記事一覧を取得する */
  fetchArticleList(): Promise<void>;
  /** 現在の編集内容を即時 `localStorage` へ下書き保存する（PAT は絶対に含めない） */
  saveDraftNow(): WeBlogCmsDraft | null;
  /** エディタ変更時にデバウンス付きで下書き自動保存をスケジュールする */
  scheduleDraftAutoSave(): void;
  /** `localStorage` に残っている未保存下書きをエディタへ復元する */
  restorePendingDraft(options?: { force?: boolean }): Promise<boolean>;
  /** `localStorage` に残っている未保存下書きを破棄する */
  discardPendingDraft(): void;
  /** 拡張 frontmatter JSON テキストの編集内容を検証・反映する */
  updateExtraFrontmatterText(rawText: string): void;
  /** 新規記事作成状態へエディタを初期化する */
  startNewArticle(options?: { force?: boolean }): Promise<boolean>;
  /** 既存記事を読み込んで編集モードで開く（未知 frontmatter も保持） */
  openArticle(
    summary: WeBlogCmsArticleSummary,
    options?: {
      force?: boolean;
    },
  ): Promise<boolean>;
  /** 削除確認モーダルを開く */
  requestDeleteArticle(summary: WeBlogCmsArticleSummary): void;
  /** 削除確認モーダルを閉じる */
  cancelDeleteArticle(): void;
  /** 選択中の記事を削除する */
  confirmDeleteArticle(): Promise<void>;
  /** 本文の指定カーソル位置へスニペットを挿入し、自動保存をトリガする */
  insertSnippetAtCursor(
    snippet: string,
    selectionStart?: number,
    selectionEnd?: number,
    options?: {
      ensureNewlines?: boolean;
    },
  ): number;
  /**
   * 画像ファイルをカーソル位置へ添付する
   * - 認証済みの場合は `githubClient` 経由でアップロードし本番画像記法を挿入
   * - 未認証時はローカル下書き画像として保持しプレビュー可能な仮パスを挿入
   */
  attachOrUploadImageFile(
    file: File,
    selectionStart?: number,
    selectionEnd?: number,
    options?: {
      fromPaste?: boolean;
    },
  ): Promise<number | null>;
  /** 後方互換: ファイル選択ボタンからの画像アップロード／添付 */
  uploadImageFile(
    file: File,
    selectionStart?: number,
    selectionEnd?: number,
  ): Promise<number | null>;
  /** ローカル下書き画像を一覧から削除する */
  removeLocalDraftImage(id: string): void;
  /** 認証設定後に未アップロードのローカル下書き画像を GitHub へ一括アップロードし本文パスを置換する */
  uploadLocalDraftImages(): Promise<void>;
  /** GitHub Contents API へ記事を作成（または SHA 指定で上書き更新）する */
  submitArticle(): Promise<void>;
}
