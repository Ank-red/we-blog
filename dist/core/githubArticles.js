import {
  buildArticleFilePath,
  decodeBase64ToUtf8,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  sanitizeDirectoryPath,
  sanitizePathSegment,
  stripMarkdownExtension,
} from "./githubBase64.js";
import {
  buildAuthHeaders,
  formatSafeErrorMessage,
  readGitHubErrorMessage,
  validateGitHubCredentials,
} from "./githubHttp.js";
import { buildArticleMarkdown, parseArticleMarkdown } from "./markdown.js";
export function resolveArticlePath(repoConfig, slugOrPath) {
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
export async function verifyConnectionOp(repoConfig, token, fetchImpl = fetch) {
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
      const data = await response.json().catch(() => ({}));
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
export async function listArticlesOp(repoConfig, token, fetchImpl = fetch) {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, items: [], message: valid.message };
  }
  let contentDir;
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
    const raw = await response.json();
    if (!Array.isArray(raw)) {
      return {
        ok: false,
        items: [],
        status: response.status,
        message: "指定された contentDir はディレクトリではありません",
      };
    }
    const items = [];
    for (const entry of raw) {
      const item = entry;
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
export async function getArticleOp(
  repoConfig,
  token,
  slugOrPath,
  fetchImpl = fetch,
) {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, message: valid.message };
  }
  let filePath;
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
    const item = await response.json();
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
export async function publishArticleOp(
  repoConfig,
  token,
  input,
  fetchImpl = fetch,
) {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return {
      ok: false,
      path: "",
      message: valid.message,
    };
  }
  let filePath;
  try {
    const explicitPath = input.path?.trim();
    if (explicitPath) {
      const cleanExplicit = sanitizePathSegment(
        explicitPath,
        "有効な記事ファイルパス（path）を指定してください",
      );
      if (!/\.(md|mdx)$/i.test(cleanExplicit)) {
        throw new Error(
          "記事ファイルパス（path）は .md または .mdx 拡張子である必要があります",
        );
      }
      filePath = resolveArticlePath(repoConfig, cleanExplicit);
    } else {
      filePath = buildArticleFilePath(
        repoConfig.contentDir ?? "content/article",
        input.slug,
      );
    }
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
    const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : "";
    try {
      const checkResponse = await fetchImpl(`${contentsUrl}${refQuery}`, {
        method: "GET",
        headers: buildAuthHeaders(valid.cleanToken),
      });
      if (checkResponse.ok) {
        const existing = await checkResponse.json().catch(() => ({}));
        const existingSha =
          typeof existing.sha === "string" ? existing.sha : undefined;
        return {
          ok: false,
          path: filePath,
          status: 409,
          conflict: true,
          existingSha,
          message: `同名の記事ファイル (${filePath}) が既に存在するため新規作成を中止しました (409 Conflict)。上書きする場合は既存記事を開いて更新するか、別のファイル名 (slug) を指定してください`,
        };
      }
      if (checkResponse.status !== 404) {
        const apiMsg = await readGitHubErrorMessage(checkResponse, [
          valid.cleanToken,
        ]);
        return {
          ok: false,
          path: filePath,
          status: checkResponse.status,
          message: `記事 (${filePath}) の事前確認に失敗しました (${checkResponse.status}): ${apiMsg}`,
        };
      }
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
      };
    }
  }
  const markdown = buildArticleMarkdown(input);
  const encodedContent = encodeUtf8ToBase64(markdown);
  const isUpdate = mode === "update";
  const commitMessage =
    input.commitMessage?.trim() ||
    (isUpdate
      ? `Change: 記事「${input.title.trim()}」を更新`
      : `Add: 記事「${input.title.trim()}」を投稿`);
  const payload = {
    message: commitMessage,
    content: encodedContent,
  };
  if (sha) {
    payload.sha = sha;
  }
  if (branch) {
    payload.branch = branch;
  }
  try {
    const response = await fetchImpl(contentsUrl, {
      method: "PUT",
      headers: buildAuthHeaders(valid.cleanToken, true),
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      const resData = await response.json().catch(() => ({}));
      return {
        ok: true,
        path: resData.content?.path ?? filePath,
        sha: resData.content?.sha,
        status: response.status,
        message: isUpdate
          ? `記事 (${filePath}) を更新しました`
          : `記事 (${filePath}) の送信に成功しました`,
      };
    }
    if (response.status === 409 || (!isUpdate && response.status === 422)) {
      return {
        ok: false,
        path: filePath,
        status: response.status,
        conflict: true,
        message: isUpdate
          ? "記事の保存が競合しました (409 Conflict)。リモート側で更新されているため、最新の記事を再読み込みしてからやり直してください"
          : `同名の記事ファイル (${filePath}) が既に存在するか競合しました (${response.status})。別のファイル名 (slug) を指定するか、既存記事を開いて更新してください`,
      };
    }
    const apiMsg = await readGitHubErrorMessage(response, [valid.cleanToken]);
    return {
      ok: false,
      path: filePath,
      status: response.status,
      message: `GitHub API エラー (${response.status}): ${apiMsg}`,
    };
  } catch (err) {
    return {
      ok: false,
      path: filePath,
      message: `通信エラーが発生しました: ${formatSafeErrorMessage(err, [valid.cleanToken])}`,
    };
  }
}
export async function deleteArticleOp(
  repoConfig,
  token,
  pathOrSlug,
  sha,
  message,
  fetchImpl = fetch,
) {
  const valid = validateGitHubCredentials(repoConfig, token);
  if (!valid.ok) {
    return { ok: false, path: "", message: valid.message };
  }
  const cleanSha = sha.trim();
  if (!cleanSha) {
    return {
      ok: false,
      path: "",
      message: "削除に必要なファイル SHA が指定されていません",
    };
  }
  let filePath;
  try {
    filePath = resolveArticlePath(repoConfig, pathOrSlug);
  } catch (err) {
    return {
      ok: false,
      path: "",
      message: formatSafeErrorMessage(err, [valid.cleanToken]),
    };
  }
  const payload = {
    message: message?.trim() || `Remove: 記事 (${filePath}) を削除`,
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
