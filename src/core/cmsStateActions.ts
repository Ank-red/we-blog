/**
 * We-Blog CMS 状態管理の公開サイトテーマ同期・記事通信・画像添付アクション群
 */
import type { WeBlogGithubClient } from "./githubClient.ts";
import { sanitizeSecretFromText } from "./githubClient.ts";
import type {
  WeBlogCmsArticleDetail,
  WeBlogCmsArticleSummary,
  WeBlogLocalDraftImage,
  WeBlogRepoConfig,
  WeBlogSiteThemeConfig,
} from "./types.ts";
import {
  createLocalDraftImage,
  readValidatedImageFile,
} from "./cmsEditorModel.ts";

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
    options?: { ensureNewlines?: boolean },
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
export async function fetchSiteThemeConfigAction(
  state: CmsSiteThemeState,
  deps: CmsSiteThemeDeps,
): Promise<void> {
  if (!state.isSaved || !state.hasRepoConfig) {
    deps.setSiteThemeStatus(
      "公開サイトテーマ設定を読み込むにはリポジトリ設定とトークンが必要です",
      "error",
    );
    return;
  }
  const requestedPath = state.siteThemePath;
  const requestedTrimmed = requestedPath.trim();
  state.isLoadingSiteTheme = true;
  deps.setSiteThemeStatus(
    `公開サイトテーマ設定 (${requestedPath}) を読み込んでいます...`,
    "info",
  );
  try {
    const result = await deps.client.getSiteThemeConfig(
      deps.getRepoConfig(),
      state.token,
      requestedPath,
    );
    if (state.siteThemePath.trim() !== requestedTrimmed) return;
    if (result.ok && result.config) {
      state.siteTheme = result.config;
      state.siteThemeSha = result.sha;
      state.isSiteThemeDefault = result.isDefault === true;
      deps.setLoadedPath(
        result.sha ? (result.path || requestedTrimmed).trim() : undefined,
      );
      deps.setSiteThemeStatus(result.message, "info");
    } else {
      deps.setSiteThemeStatus(result.message, "error");
    }
  } finally {
    state.isLoadingSiteTheme = false;
  }
}

/** 公開サイトテーマ設定 JSON をリポジトリへ保存する */
export async function saveSiteThemeConfigAction(
  state: CmsSiteThemeState,
  deps: CmsSiteThemeDeps,
): Promise<void> {
  if (!state.isSaved || !state.hasRepoConfig) {
    const msg =
      "公開サイトテーマ設定を保存するにはリポジトリ設定とトークンが必要です";
    deps.setSiteThemeStatus(msg, "error");
    deps.setStatus(msg, "error");
    return;
  }
  const targetPath = state.siteThemePath;
  const requestedTrimmed = targetPath.trim();
  state.isSavingSiteTheme = true;
  deps.setSiteThemeStatus(
    `公開サイトテーマ設定 (${targetPath}) を GitHub へ保存しています...`,
    "info",
  );
  try {
    const result = await deps.client.saveSiteThemeConfig(
      deps.getRepoConfig(),
      state.token,
      deps.getSiteTheme(),
      {
        path: targetPath,
        sha: state.siteThemeSha,
        commitMessage: state.siteThemeCommitMessage || undefined,
      },
    );
    const kind = result.ok ? "success" : "error";
    deps.setSiteThemeStatus(result.message, kind);
    deps.setStatus(result.message, kind);
    if (result.ok && state.siteThemePath.trim() === requestedTrimmed) {
      if (result.sha) state.siteThemeSha = result.sha;
      state.isSiteThemeDefault = false;
      deps.setLoadedPath((result.path || requestedTrimmed).trim());
      state.siteThemeCommitMessage = "";
    }
  } finally {
    state.isSavingSiteTheme = false;
  }
}

/** 対象リポジトリへの接続・認証テストを実行する */
export async function testConnectionAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void> {
  state.isCheckingConnection = true;
  state.connectionMessage = "接続を確認しています...";
  try {
    const repoConfig = deps.getRepoConfig();
    const result = await deps.client.verifyConnection(repoConfig, state.token);
    const safeMessage = sanitizeSecretFromText(result.message, [state.token]);
    state.connectionStatus = result.ok ? "connected" : "error";
    state.connectionMessage = safeMessage;
    deps.setStatus(safeMessage, result.ok ? "success" : "error");
    if (result.ok) {
      deps.client.saveRepoConfig(repoConfig);
      await Promise.all([
        fetchArticleListAction(state, deps),
        deps.fetchSiteThemeConfig(),
      ]);
    }
  } finally {
    state.isCheckingConnection = false;
  }
}

/** リポジトリの記事一覧を取得する */
export async function fetchArticleListAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void> {
  if (!state.isSaved || !state.hasRepoConfig) {
    deps.setStatus(
      "記事一覧を取得するにはリポジトリ設定とトークンが必要です",
      "error",
    );
    return;
  }
  state.isLoadingList = true;
  try {
    const result = await deps.client.listArticles(
      deps.getRepoConfig(),
      state.token,
    );
    if (result.ok) {
      state.articles = result.items;
      deps.setStatus(result.message, "info");
    } else {
      deps.setStatus(result.message, "error");
    }
  } finally {
    state.isLoadingList = false;
  }
}

/** 既存記事を読み込んで編集状態へ反映する */
export async function openArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
  summary: WeBlogCmsArticleSummary,
): Promise<boolean> {
  state.isLoadingArticle = true;
  deps.setStatus(`記事 (${summary.name}) を読み込んでいます...`, "info");
  try {
    const result = await deps.client.getArticle(
      deps.getRepoConfig(),
      state.token,
      summary.path,
    );
    if (!result.ok || !result.article) {
      deps.setStatus(result.message, "error");
      return false;
    }
    deps.onArticleLoaded(result.article);
    deps.setStatus(result.message, "success");
    return true;
  } finally {
    state.isLoadingArticle = false;
  }
}

/** 選択中の記事を削除する */
export async function confirmDeleteArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void> {
  const target = state.deleteTarget;
  if (!target || state.isDeleting) return;
  state.isDeleting = true;
  try {
    const result = await deps.client.deleteArticle(
      deps.getRepoConfig(),
      state.token,
      target.path,
      { sha: target.sha },
    );
    deps.setStatus(result.message, result.ok ? "success" : "error");
    if (result.ok) {
      if (state.editingPath === target.path) {
        state.editingSha = undefined;
        state.editingPath = undefined;
      }
      state.deleteTarget = null;
      await fetchArticleListAction(state, deps);
    }
  } finally {
    state.isDeleting = false;
  }
}

/** GitHub Contents API へ記事を作成（または SHA 指定で上書き更新）する */
export async function submitArticleAction(
  state: CmsArticleActionState,
  deps: CmsArticleActionDeps,
): Promise<void> {
  if (state.hasUnresolvedDraftImages) {
    deps.setStatus(
      "本文またはカバー画像に未アップロードの仮画像パス（/__we-blog-draft-image__/）が残っています。先に「GitHub へ一括アップロード」を実行するか仮パスを削除してください",
      "error",
    );
    return;
  }
  if (!state.canSubmit) {
    deps.setStatus(
      state.extraFrontmatterError ||
        "リポジトリ設定・トークン・ファイル名・タイトルを入力してください",
      "error",
    );
    return;
  }
  state.isSubmitting = true;
  deps.setStatus("GitHub へ記事を送信しています...", "info");
  try {
    const result = await deps.client.publishArticle(
      deps.getRepoConfig(),
      state.token,
      {
        slug: state.slug,
        path: state.isEditingExisting ? state.editingPath : undefined,
        title: state.title,
        date: state.date,
        mode: state.isEditingExisting ? "update" : "create",
        updatedAt: state.updatedAt || undefined,
        description: state.description || undefined,
        category: state.category || undefined,
        tags: state.parsedTags,
        draft: state.draft,
        cover: state.cover || undefined,
        author: state.author || undefined,
        extraFrontmatter: deps.getExtraFrontmatter(),
        body: state.body,
        sha: state.editingSha,
        commitMessage: state.commitMessage || undefined,
      },
    );
    deps.setStatus(result.message, result.ok ? "success" : "error");
    if (result.ok) {
      deps.onArticlePublished(result.path, result.sha);
      await fetchArticleListAction(state, deps);
    }
  } finally {
    state.isSubmitting = false;
  }
}

/** 画像ファイルをカーソル位置へ添付する（認証済み時は即アップロード、未認証時はローカル下書き保持） */
export async function attachOrUploadImageFileAction(
  state: CmsImageState,
  deps: CmsImageDeps,
  file: File,
  options?: {
    selectionStart?: number;
    selectionEnd?: number;
    fromPaste?: boolean;
  },
): Promise<number | null> {
  const selectionStart = options?.selectionStart;
  const selectionEnd = options?.selectionEnd;
  const counter = deps.nextPasteCounter();
  const loaded = await readValidatedImageFile(
    file,
    Boolean(options?.fromPaste),
    counter,
  );
  if (!loaded.ok) {
    deps.setStatus(loaded.message, "error");
    return null;
  }

  if (state.isSaved && state.hasRepoConfig) {
    state.isUploadingImage = true;
    deps.setStatus(
      `画像 (${loaded.fileName}) をアップロードしています...`,
      "info",
    );
    try {
      const result = await deps.client.uploadImage(
        deps.getRepoConfig(),
        state.token,
        { fileName: loaded.fileName, bytes: loaded.bytes },
      );
      deps.setStatus(result.message, result.ok ? "success" : "error");
      if (result.ok) {
        return deps.insertSnippetAtCursor(
          `![${loaded.alt}](${result.markdownPath})`,
          selectionStart,
          selectionEnd,
          { ensureNewlines: true },
        );
      }
      return null;
    } finally {
      state.isUploadingImage = false;
    }
  }

  const draftImg = createLocalDraftImage(
    loaded.fileName,
    file.type,
    loaded.bytes,
    counter,
  );
  state.localDraftImages = [...state.localDraftImages, draftImg];
  const nextCursor = deps.insertSnippetAtCursor(
    `![${draftImg.alt}](${draftImg.placeholderPath})`,
    selectionStart,
    selectionEnd,
    { ensureNewlines: true },
  );
  deps.setStatus(
    `画像 (${draftImg.fileName}) をローカル下書きに添付しました。GitHub 認証後に一括アップロードできます`,
    "info",
  );
  return nextCursor;
}

/** 認証設定後に未アップロードのローカル下書き画像を GitHub へ一括アップロードし本文パスを置換する */
export async function uploadLocalDraftImagesAction(
  state: CmsImageState,
  deps: CmsImageDeps,
): Promise<void> {
  if (!state.isSaved || !state.hasRepoConfig) {
    deps.setStatus(
      "画像を一括アップロードするにはリポジトリ設定とトークンを保存してください",
      "error",
    );
    return;
  }
  if (state.localDraftImages.length === 0) return;

  state.isUploadingImage = true;
  const remaining: WeBlogLocalDraftImage[] = [];
  let uploadedCount = 0;

  try {
    for (const item of state.localDraftImages) {
      const result = await deps.client.uploadImage(
        deps.getRepoConfig(),
        state.token,
        { fileName: item.fileName, bytes: item.bytes },
      );
      if (result.ok) {
        uploadedCount += 1;
        state.body = state.body
          .split(item.placeholderPath)
          .join(result.markdownPath);
        if (state.cover === item.placeholderPath) {
          state.cover = result.markdownPath;
        }
      } else {
        remaining.push(item);
        deps.setStatus(result.message, "error");
      }
    }
    state.localDraftImages = remaining;
    if (uploadedCount > 0) {
      deps.scheduleDraftAutoSave();
      deps.setStatus(
        `${uploadedCount} 件のローカル下書き画像を GitHub へアップロードし本文を更新しました`,
        remaining.length === 0 ? "success" : "info",
      );
    }
  } finally {
    state.isUploadingImage = false;
  }
}
