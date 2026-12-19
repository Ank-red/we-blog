/**
 * We-Blog CMS 状態管理の公開サイトテーマ同期・記事通信・画像添付アクション群
 */
import type { WeBlogGithubClient } from "../core/githubClient.js";
import type {
  WeBlogCmsArticleDetail,
  WeBlogCmsArticleSummary,
  WeBlogLocalDraftImage,
  WeBlogRepoConfig,
  WeBlogSiteThemeConfig,
} from "../core/types.js";
/** ステータス通知コールバック */
export type CmsStatusFn = (
  message: string,
  kind?: "info" | "success" | "error",
) => void;
/** 公開サイトテーマ同期アクションが必要とする状態・依存 */
export interface CmsSiteThemeState {
  token: string;
  isSaved: boolean;
  readonly hasRepoConfig: boolean;
  siteTheme: WeBlogSiteThemeConfig;
  siteThemePath: string;
  siteThemeSha: string | undefined;
  isSiteThemeDefault: boolean;
  isLoadingSiteTheme: boolean;
  isSavingSiteTheme: boolean;
  siteThemeCommitMessage: string;
}
/** 公開サイトテーマ同期アクションの外部操作コンテキスト */
export interface CmsSiteThemeDeps {
  client: WeBlogGithubClient;
  getRepoConfig: () => WeBlogRepoConfig;
  getSiteTheme: () => WeBlogSiteThemeConfig;
  setLoadedPath: (path: string | undefined) => void;
  setStatus: CmsStatusFn;
  setSiteThemeStatus: CmsStatusFn;
}
/** 画像添付・一括アップロードアクションが必要とする状態 */
export interface CmsImageState {
  token: string;
  isSaved: boolean;
  readonly hasRepoConfig: boolean;
  isUploadingImage: boolean;
  body: string;
  cover: string;
  localDraftImages: WeBlogLocalDraftImage[];
}
/** 画像添付・一括アップロードアクションの外部操作コンテキスト */
export interface CmsImageDeps {
  client: WeBlogGithubClient;
  getRepoConfig: () => WeBlogRepoConfig;
  nextPasteCounter: () => number;
  setStatus: CmsStatusFn;
  scheduleDraftAutoSave: () => void;
  insertSnippetAtCursor: (
    snippet: string,
    selectionStart?: number,
    selectionEnd?: number,
    options?: {
      ensureNewlines?: boolean;
    },
  ) => number;
}
/** 記事一覧・接続確認・送信・削除アクションが必要とする状態 */
export interface CmsArticleActionState {
  token: string;
  isSaved: boolean;
  readonly hasRepoConfig: boolean;
  readonly isEditingExisting: boolean;
  readonly hasUnresolvedDraftImages: boolean;
  readonly canSubmit: boolean;
  readonly parsedTags: string[];
  extraFrontmatterError: string;
  isCheckingConnection: boolean;
  connectionStatus: "idle" | "connected" | "error";
  connectionMessage: string;
  articles: WeBlogCmsArticleSummary[];
  isLoadingList: boolean;
  isLoadingArticle: boolean;
  isDeleting: boolean;
  isSubmitting: boolean;
  deleteTarget: WeBlogCmsArticleSummary | null;
  editingSha: string | undefined;
  editingPath: string | undefined;
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  commitMessage: string;
}
/** 記事アクションの外部操作コンテキスト */
export interface CmsArticleActionDeps {
  client: WeBlogGithubClient;
  getRepoConfig: () => WeBlogRepoConfig;
  getExtraFrontmatter: () => Record<string, unknown>;
  setStatus: CmsStatusFn;
  fetchSiteThemeConfig: () => Promise<void>;
  onArticleLoaded: (article: WeBlogCmsArticleDetail) => void;
  onArticlePublished: (
    path: string | undefined,
    sha: string | undefined,
  ) => void;
}
/** リポジトリから公開サイトテーマ設定 JSON を読み込む */
export declare function fetchSiteThemeConfigAction(
  state: CmsSiteThemeState,
  deps: CmsSiteThemeDeps,
): Promise<void>;
/** 公開サイトテーマ設定 JSON をリポジトリへ保存する */
export declare function saveSiteThemeConfigAction(
  state: CmsSiteThemeState,
  deps: CmsSiteThemeDeps,
): Promise<void>;
/** 対象リポジトリへの接続・認証テストを実行する */
export declare function testConnectionAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void>;
/** リポジトリの記事一覧を取得する */
export declare function fetchArticleListAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void>;
/** 既存記事を読み込んで編集状態へ反映する */
export declare function openArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
  summary: WeBlogCmsArticleSummary,
): Promise<boolean>;
/** 選択中の記事を削除する */
export declare function confirmDeleteArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void>;
/** GitHub Contents API へ記事を作成（または SHA 指定で上書き更新）する */
export declare function submitArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void>;
/** 画像ファイルをカーソル位置へ添付する（認証済み時は即アップロード、未認証時はローカル下書き保持） */
export declare function attachOrUploadImageFileAction(
  state: CmsImageState,
  deps: CmsImageDeps,
  file: File,
  selectionStart?: number,
  selectionEnd?: number,
  options?: {
    fromPaste?: boolean;
  },
): Promise<number | null>;
/** 認証設定後に未アップロードのローカル下書き画像を GitHub へ一括アップロードし本文パスを置換する */
export declare function uploadLocalDraftImagesAction(
  state: CmsImageState,
  deps: CmsImageDeps,
): Promise<void>;
