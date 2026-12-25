import { sanitizeSecretFromText } from "./githubClient.js";
import {
  createLocalDraftImage,
  readValidatedImageFile,
} from "./cmsEditorModel.js";
export async function fetchSiteThemeConfigAction(state, deps) {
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
export async function saveSiteThemeConfigAction(state, deps) {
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
export async function testConnectionAction(state, deps) {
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
export async function fetchArticleListAction(state, deps) {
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
export async function openArticleAction(state, deps, summary) {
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
export async function confirmDeleteArticleAction(state, deps) {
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
export async function submitArticleAction(state, deps) {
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
export async function attachOrUploadImageFileAction(
  state,
  deps,
  file,
  options,
) {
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
export async function uploadLocalDraftImagesAction(state, deps) {
  if (!state.isSaved || !state.hasRepoConfig) {
    deps.setStatus(
      "画像を一括アップロードするにはリポジトリ設定とトークンを保存してください",
      "error",
    );
    return;
  }
  if (state.localDraftImages.length === 0) return;
  state.isUploadingImage = true;
  const remaining = [];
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
