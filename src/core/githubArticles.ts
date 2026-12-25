/**
 * GitHub Contents API を介したリポジトリ接続確認および記事 CRUD 操作
 */
import {
  buildArticleFilePath,
  decodeBase64ToUtf8,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  sanitizeDirectoryPath,
  sanitizePathSegment,
  stripMarkdownExtension,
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
  GitHubRepoResponse,
  GitHubWriteResponse,
} from "./githubHttp.ts";
import { buildArticleMarkdown, parseArticleMarkdown } from "./markdown.ts";
import type {
  WeBlogCmsArticleSummary,
  WeBlogConnectionResult,
  WeBlogDeleteResult,
  WeBlogGetArticleResult,
  WeBlogListArticlesResult,
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
} from "./types.ts";

/**
 * 記事のスラグまたはフルパスをリポジトリ内パスへ解決する
 */
function resolveArticlePath(
  repoConfig: WeBlogRepoConfig,
  slugOrPath: string,
): string {
  const contentDir = sanitizeDirectoryPath(
    repoConfig.contentDir,
    "content/article",
    "有効な記事ディレクトリ（contentDir）を指定してください",
  );
  const cleaned = sanitizePathSegment(
    slugOrPath,
    "有効な記事ファイル名（slug または path）を指定してください",
  );

  if (
    contentDir &&
    (cleaned === contentDir || cleaned.startsWith(`${contentDir}/`))
  ) {
    return /\.(md|mdx)$/i.test(cleaned) ? cleaned : `${cleaned}.md`;
  }
  return buildArticleFilePath(contentDir, cleaned);
}

/**
 * 対象リポジトリへの接続・認証および書き込み権限を確認する
 */
export async function verifyConnectionOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  fetchImpl: FetchLike = fetch,
): Promise<WeBlogConnectionResult> {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, message: valid.message };
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}`;

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: buildAuthHeaders(valid.cleanToken),
    });

    if (response.ok) {
      const data = (await response
        .json()
        .catch(() => ({}))) as GitHubRepoResponse;
      const canPush = data.permissions?.push;
      const permissionNote =
        canPush === false
          ? "（読み取り専用権限のため記事の保存はできません）"
          : "";
      return {
        ok: true,
        defaultBranch: data.default_branch,
        permissions: data.permissions,
        status: response.status,
        message: `接続に成功しました (${valid.owner}/${valid.repo})${permissionNote}`,
      };
    }

    if (response.status === 401) {
      return {
        ok: false,
        status: 401,
        message:
          "認証に失敗しました (401)。Fine-grained PAT が有効か確認してください",
      };
    }
    if (response.status === 403) {
      return {
        ok: false,
        status: 403,
        message:
          "リポジトリへのアクセス権限がありません (403)。PAT の権限設定を確認してください",
      };
    }
    if (response.status === 404) {
      return {
        ok: false,
        status: 404,
        message:
          "リポジトリが見つかりません (404)。owner / repo 名または PAT の対象リポジトリ設定を確認してください",
      };
    }

    const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
    return {
      ok: false,
      status: response.status,
      message: `GitHub API エラー (${response.status}): ${apiMsg}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}

/**
 * 指定ディレクトリの Markdown 記事一覧を取得する
 */
export async function listArticlesOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  fetchImpl: FetchLike = fetch,
): Promise<WeBlogListArticlesResult> {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, items: [], message: valid.message };
  }

  let contentDir: string;
  try {
    contentDir = sanitizeDirectoryPath(
      repoConfig.contentDir,
      "content/article",
      "有効な記事ディレクトリ（contentDir）を指定してください",
    );
  } catch (err) {
    return {
      ok: false,
      items: [],
      message: formatSafeErrorMessage(err, [valid.cleanToken]),
    };
  }
  const encodedDir = encodeGitHubPath(contentDir);
  const branch = repoConfig.branch?.trim();
  const query = branch ? `?ref=${encodeURIComponent(branch)}` : "";
  const contentsPath = encodedDir ? `/contents/${encodedDir}` : "/contents";
  const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}${contentsPath}${query}`;

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: buildAuthHeaders(valid.cleanToken),
    });

    if (response.status === 404) {
      return {
        ok: true,
        items: [],
        status: 404,
        message: `ディレクトリ (${contentDir || "/"}) にまだ記事がありません`,
      };
    }

    if (!response.ok) {
      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        items: [],
        status: response.status,
        message: `記事一覧の取得に失敗しました (${response.status}): ${apiMsg}`,
      };
    }

    const raw = (await response.json()) as unknown;
    if (!Array.isArray(raw)) {
      return {
        ok: false,
        items: [],
        status: response.status,
        message: "指定された contentDir はディレクトリではありません",
      };
    }

    const items: WeBlogCmsArticleSummary[] = [];
    for (const entry of raw) {
      const item = entry as GitHubContentItem;
      if (
        item.type !== "file" ||
        typeof item.name !== "string" ||
        !/\.(md|mdx)$/i.test(item.name) ||
        typeof item.path !== "string" ||
        typeof item.sha !== "string"
      ) {
        continue;
      }
      items.push({
        name: item.name,
        slug: stripMarkdownExtension(item.name),
        path: item.path,
        sha: item.sha,
        size: typeof item.size === "number" ? item.size : 0,
        htmlUrl: item.html_url,
      });
    }

    items.sort((a, b) => a.name.localeCompare(b.name, "ja"));

    return {
      ok: true,
      items,
      status: response.status,
      message: `${items.length} 件の記事を取得しました`,
    };
  } catch (err) {
    return {
      ok: false,
      items: [],
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}

/**
 * 個別記事の本文・frontmatter・SHA を取得する
 */
export async function getArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  slugOrPath: string,
  fetchImpl: FetchLike = fetch,
): Promise<WeBlogGetArticleResult> {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, message: valid.message };
  }

  let filePath: string;
  try {
    filePath = resolveArticlePath(repoConfig, slugOrPath);
  } catch (err) {
    return {
      ok: false,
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

    if (!response.ok) {
      const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
      return {
        ok: false,
        status: response.status,
        message: `記事 (${filePath}) の取得に失敗しました (${response.status}): ${apiMsg}`,
      };
    }

    const item = (await response.json()) as GitHubContentItem;
    if (typeof item.sha !== "string" || typeof item.content !== "string") {
      return {
        ok: false,
        status: response.status,
        message: "記事データの形式が不正です（content / sha が不足しています）",
      };
    }

    const raw = decodeBase64ToUtf8(item.content);
    const parsed = parseArticleMarkdown(raw);
    const resolvedPath = item.path ?? filePath;
    const baseName = resolvedPath.split("/").pop() ?? resolvedPath;

    return {
      ok: true,
      status: response.status,
      article: {
        slug: stripMarkdownExtension(baseName),
        path: resolvedPath,
        sha: item.sha,
        raw,
        data: parsed.data,
        body: parsed.body,
      },
      message: `記事 (${resolvedPath}) を読み込みました`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}

/**
 * 記事公開対象のリポジトリ内ファイルパスを解決する
 */
function resolvePublishArticlePath(
  repoConfig: WeBlogRepoConfig,
  input: WeBlogPublishInput,
): string {
  const explicitPath = input.path?.trim();
  if (!explicitPath) {
    return buildArticleFilePath(
      repoConfig.contentDir ?? "content/article",
      input.slug,
    );
  }
  const cleanExplicit = sanitizePathSegment(
    explicitPath,
    "有効な記事ファイルパス（path）を指定してください",
  );
  if (!/\.(md|mdx)$/i.test(cleanExplicit)) {
    throw new Error(
      "記事ファイルパス（path）は .md または .mdx 拡張子である必要があります",
    );
  }
  return resolveArticlePath(repoConfig, cleanExplicit);
}

/**
 * 新規作成時に同名ファイルが存在しないか事前確認する
 */
async function checkArticleCreateConflict(context: {
  contentsUrl: string;
  branch?: string;
  token: string;
  filePath: string;
  fetchImpl: FetchLike;
}): Promise<WeBlogPublishResult | null> {
  const refQuery = context.branch
    ? `?ref=${encodeURIComponent(context.branch)}`
    : "";
  try {
    const checkResponse = await context.fetchImpl(
      `${context.contentsUrl}${refQuery}`,
      {
        method: "GET",
        headers: buildAuthHeaders(context.token),
      },
    );

    if (checkResponse.ok) {
      const existing = (await checkResponse
        .json()
        .catch(() => ({}))) as GitHubContentItem;
      const existingSha =
        typeof existing.sha === "string" ? existing.sha : undefined;
      return {
        ok: false,
        path: context.filePath,
        status: 409,
        conflict: true,
        existingSha,
        message: `同名の記事ファイル (${context.filePath}) が既に存在するため新規作成を中止しました (409 Conflict)。上書きする場合は既存記事を開いて更新するか、別のファイル名 (slug) を指定してください`,
      };
    }

    if (checkResponse.status !== 404) {
      const apiMsg = await readGitHubErrorMessage(checkResponse, [
        context.token,
      ]);
      return {
        ok: false,
        path: context.filePath,
        status: checkResponse.status,
        message: `記事 (${context.filePath}) の事前確認に失敗しました (${checkResponse.status}): ${apiMsg}`,
      };
    }
    return null;
  } catch (err) {
    return {
      ok: false,
      path: context.filePath,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [context.token])}`,
    };
  }
}

/**
 * GitHub Contents API へ記事本文を PUT 送信する
 */
async function putArticleContent(context: {
  contentsUrl: string;
  branch?: string;
  token: string;
  filePath: string;
  input: WeBlogPublishInput;
  sha?: string;
  isUpdate: boolean;
  fetchImpl: FetchLike;
}): Promise<WeBlogPublishResult> {
  const markdown = buildArticleMarkdown(context.input);
  const encodedContent = encodeUtf8ToBase64(markdown);
  const commitMessage =
    context.input.commitMessage?.trim() ||
    (context.isUpdate
      ? `Change: 記事「${context.input.title.trim()}」を更新`
      : `Add: 記事「${context.input.title.trim()}」を投稿`);

  const payload: Record<string, string> = {
    message: commitMessage,
    content: encodedContent,
  };
  if (context.sha) payload.sha = context.sha;
  if (context.branch) payload.branch = context.branch;

  try {
    const response = await context.fetchImpl(context.contentsUrl, {
      method: "PUT",
      headers: buildAuthHeaders(context.token, true),
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const resData = (await response
        .json()
        .catch(() => ({}))) as GitHubWriteResponse;
      return {
        ok: true,
        path: resData.content?.path ?? context.filePath,
        sha: resData.content?.sha,
        status: response.status,
        message: context.isUpdate
          ? `記事 (${context.filePath}) を更新しました`
          : `記事 (${context.filePath}) の送信に成功しました`,
      };
    }

    if (
      response.status === 409 ||
      (!context.isUpdate && response.status === 422)
    ) {
      return {
        ok: false,
        path: context.filePath,
        status: response.status,
        conflict: true,
        message: context.isUpdate
          ? "記事の保存が競合しました (409 Conflict)。リモート側で更新されているため、最新の記事を再読み込みしてからやり直してください"
          : `同名の記事ファイル (${context.filePath}) が既に存在するか競合しました (${response.status})。別のファイル名 (slug) を指定するか、既存記事を開いて更新してください`,
      };
    }

    const apiMsg = await readGitHubErrorMessage(response, [context.token]);
    return {
      ok: false,
      path: context.filePath,
      status: response.status,
      message: `GitHub API エラー (${response.status}): ${apiMsg}`,
    };
  } catch (err) {
    return {
      ok: false,
      path: context.filePath,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [context.token])}`,
    };
  }
}

/**
 * 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する
 * （新規作成時は既存ファイルの事前確認を行い、意図しない上書きを防止する）
 */
export async function publishArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  input: WeBlogPublishInput,
  fetchImpl: FetchLike = fetch,
): Promise<WeBlogPublishResult> {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, path: "", message: valid.message };
  }

  let filePath: string;
  try {
    filePath = resolvePublishArticlePath(repoConfig, input);
  } catch (err) {
    return {
      ok: false,
      path: "",
      message: formatSafeErrorMessage(err, [valid.cleanToken]),
    };
  }

  const sha = input.sha?.trim();
  const mode = input.mode ?? (sha ? "update" : "create");
  if (mode === "update" && !sha) {
    return {
      ok: false,
      path: filePath,
      message:
        "既存記事の更新にはファイル SHA が必要です。最新の記事を再読み込みしてから保存してください",
    };
  }

  const branch = repoConfig.branch?.trim();
  const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;
  if (mode === "create") {
    const conflict = await checkArticleCreateConflict({
      contentsUrl,
      branch,
      token: valid.cleanToken,
      filePath,
      fetchImpl,
    });
    if (conflict) return conflict;
  }

  return putArticleContent({
    contentsUrl,
    branch,
    token: valid.cleanToken,
    filePath,
    input,
    sha,
    isUpdate: mode === "update",
    fetchImpl,
  });
}

/**
 * 指定リポジトリの記事ファイルを削除する
 */
export async function deleteArticleOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  pathOrSlug: string,
  options: { sha: string; message?: string; fetchImpl?: FetchLike },
): Promise<WeBlogDeleteResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, path: "", message: valid.message };
  }

  const cleanSha = options.sha.trim();
  if (!cleanSha) {
    return {
      ok: false,
      path: "",
      message: "削除に必要なファイル SHA が指定されていません",
    };
  }

  let filePath: string;
  try {
    filePath = resolveArticlePath(repoConfig, pathOrSlug);
  } catch (err) {
    return {
      ok: false,
      path: "",
      message: formatSafeErrorMessage(err, [valid.cleanToken]),
    };
  }

  const payload: Record<string, string> = {
    message: options.message?.trim() || `Remove: 記事 (${filePath}) を削除`,
    sha: cleanSha,
  };
  if (repoConfig.branch?.trim()) {
    payload.branch = repoConfig.branch.trim();
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/contents/${encodeGitHubPath(filePath)}`;

  try {
    const response = await fetchImpl(url, {
      method: "DELETE",
      headers: buildAuthHeaders(valid.cleanToken, true),
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      return {
        ok: true,
        path: filePath,
        status: response.status,
        message: `記事 (${filePath}) を削除しました`,
      };
    }

    if (response.status === 409) {
      return {
        ok: false,
        path: filePath,
        status: 409,
        message:
          "記事の削除が競合しました (409 Conflict)。最新の記事一覧を再読み込みしてからやり直してください",
      };
    }

    const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
    return {
      ok: false,
      path: filePath,
      status: response.status,
      message: `記事の削除に失敗しました (${response.status}): ${apiMsg}`,
    };
  } catch (err) {
    return {
      ok: false,
      path: filePath,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}
