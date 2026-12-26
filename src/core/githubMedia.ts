/**
 * GitHub Contents API を介した画像アップロードおよび公開サイトテーマ設定 JSON の読み書き
 */
import {
  buildAssetFilePath,
  buildMediaPublicPath,
  decodeBase64ToUtf8,
  encodeBytesToBase64,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  sanitizeSiteThemePath,
} from "./githubBase64.ts";
import {
  buildAuthHeaders,
  formatSafeErrorMessage,
  readGitHubErrorMessage,
  validateGitHubCredentials,
} from "./githubHttp.ts";
import type {
  FetchLike,
  GitHubContentItem,
  GitHubWriteResponse,
} from "./githubHttp.ts";
import {
  createDefaultSiteThemeConfig,
  normalizeSiteThemeConfig,
} from "./themeEngine.ts";
import type {
  WeBlogGetSiteThemeResult,
  WeBlogRepoConfig,
  WeBlogSaveSiteThemeOptions,
  WeBlogSaveSiteThemeResult,
  WeBlogSiteThemeConfig,
  WeBlogUploadImageOptions,
  WeBlogUploadImageResult,
} from "./types.ts";

/** 公開サイトテーマ JSON の既定リポジトリ内パス */
export const DEFAULT_SITE_THEME_PATH = "content/site-theme.json";

/** 画像アップロードの最大許容サイズ（10 MB） */
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024;

/** 画像アップロード操作の追加オプション */
export interface UploadImageOpOptions extends WeBlogUploadImageOptions {
  defaults?: { mediaDir?: string; mediaPublicPath?: string };
  fetchImpl?: FetchLike;
}

/**
 * 画像バイナリの検証とリポジトリ内／公開用パスの解決を行う
 */
function prepareImageUpload(context: {
  repoConfig: WeBlogRepoConfig;
  fileName: string;
  bytes: Uint8Array;
  options?: UploadImageOpOptions;
}):
  | {
      ok: true;
      filePath: string;
      publicMarkdownPath: string;
      targetPublicPath?: string;
    }
  | { ok: false; message: string } {
  if (context.bytes.byteLength === 0) {
    return { ok: false, message: "空の画像ファイルはアップロードできません" };
  }
  if (context.bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      message: "画像ファイルサイズが上限（10 MB）を超えています",
    };
  }

  const targetDir =
    context.options?.mediaDir ??
    context.repoConfig.mediaDir ??
    context.options?.defaults?.mediaDir ??
    "public/images";
  const targetPublicPath =
    context.options?.mediaPublicPath ??
    context.repoConfig.mediaPublicPath ??
    context.options?.defaults?.mediaPublicPath;
  const filePath = buildAssetFilePath(targetDir, context.fileName);
  return {
    ok: true,
    filePath,
    publicMarkdownPath: buildMediaPublicPath(filePath, targetPublicPath),
    targetPublicPath,
  };
}

async function handleUploadImageResponse(
  response: Response,
  prepared: {
    filePath: string;
    publicMarkdownPath: string;
    targetPublicPath?: string;
  },
  cleanToken: string,
): Promise<WeBlogUploadImageResult> {
  const { filePath, publicMarkdownPath, targetPublicPath } = prepared;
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

  const apiMsg = await readGitHubErrorMessage(response, [cleanToken]);
  return {
    ok: false,
    path: filePath,
    markdownPath: "",
    status: response.status,
    message: `画像のアップロードに失敗しました (${response.status}): ${apiMsg}`,
  };
}

/**
 * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` へアップロードする
 */
export async function uploadImageOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  file: { fileName: string; bytes: Uint8Array },
  options?: UploadImageOpOptions,
): Promise<WeBlogUploadImageResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, path: "", markdownPath: "", message: valid.message };
  }

  let prepared: Extract<ReturnType<typeof prepareImageUpload>, { ok: true }>;
  try {
    const result = prepareImageUpload({
      repoConfig,
      fileName: file.fileName,
      bytes: file.bytes,
      options,
    });
    if (!result.ok) {
      return { ok: false, path: "", markdownPath: "", message: result.message };
    }
    prepared = result;
  } catch (err) {
    return {
      ok: false,
      path: "",
      markdownPath: "",
      message: formatSafeErrorMessage(err, [valid.cleanToken]),
    };
  }

  const { filePath } = prepared;
  const commitMsg =
    options?.message?.trim() || `Add: 画像 (${file.fileName.trim()}) を追加`;

  const payload: Record<string, string> = {
    message: commitMsg,
    content: encodeBytesToBase64(file.bytes),
  };
  if (repoConfig.branch?.trim()) payload.branch = repoConfig.branch.trim();

  const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

  try {
    const response = await fetchImpl(url, {
      method: "PUT",
      headers: buildAuthHeaders(valid.cleanToken, true),
      body: JSON.stringify(payload),
    });
    return await handleUploadImageResponse(
      response,
      prepared,
      valid.cleanToken,
    );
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
export async function getSiteThemeConfigOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  path = DEFAULT_SITE_THEME_PATH,
  fetchImpl: FetchLike = fetch,
): Promise<WeBlogGetSiteThemeResult> {
  const valid = validateGitHubCredentials(repoConfig, token);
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
      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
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

    const config = normalizeSiteThemeConfig(parsed);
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

async function handleSaveSiteThemeResponse(
  response: Response,
  filePath: string,
  isUpdate: boolean,
  cleanToken: string,
): Promise<WeBlogSaveSiteThemeResult> {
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

  const apiMsg = await readGitHubErrorMessage(response, [cleanToken]);
  return {
    ok: false,
    path: filePath,
    status: response.status,
    message: `公開サイトテーマ設定の保存に失敗しました (${response.status}): ${apiMsg}`,
  };
}

/**
 * 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する
 */
export async function saveSiteThemeConfigOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  config: WeBlogSiteThemeConfig,
  options?: WeBlogSaveSiteThemeOptions & { fetchImpl?: FetchLike },
): Promise<WeBlogSaveSiteThemeResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const targetPath = options?.path ?? DEFAULT_SITE_THEME_PATH;
  const valid = validateGitHubCredentials(repoConfig, token);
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
  const defaultCommitMsg = isUpdate
    ? "Change: 公開サイトテーマ設定を更新"
    : "Add: 公開サイトテーマ設定を作成";
  const commitMessage = options?.commitMessage?.trim() || defaultCommitMsg;

  const payload: Record<string, string> = {
    message: commitMessage,
    content: encodeUtf8ToBase64(serialized),
  };
  if (sha) payload.sha = sha;
  if (repoConfig.branch?.trim()) payload.branch = repoConfig.branch.trim();

  const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

  try {
    const response = await fetchImpl(url, {
      method: "PUT",
      headers: buildAuthHeaders(valid.cleanToken, true),
      body: JSON.stringify(payload),
    });
    return await handleSaveSiteThemeResponse(
      response,
      filePath,
      isUpdate,
      valid.cleanToken,
    );
  } catch (err) {
    return {
      ok: false,
      path: filePath,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}
