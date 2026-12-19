import {
  isValidGitBranchName,
  isValidGitHubOwner,
  isValidGitHubRepo,
  sanitizeSecretFromText,
} from "./githubBase64.js";
export function safeGetGlobalStorage(kind) {
  try {
    const ref = globalThis[kind];
    return ref !== undefined ? ref : null;
  } catch {
    return null;
  }
}
export function safeStorageGet(storage, key) {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}
export function safeStorageSet(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
export function safeStorageRemove(storage, key) {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {}
}
export function buildAuthHeaders(cleanToken, hasJsonBody = false) {
  const headers = {
    Authorization: `Bearer ${cleanToken}`,
    Accept: "application/vnd.github+json",
  };
  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}
export async function readGitHubErrorMessage(response, extraSecrets) {
  let rawMessage = "";
  const bodyText = await response.text().catch(() => "");
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText);
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        rawMessage = parsed.message;
      } else {
        rawMessage = bodyText;
      }
    } catch {
      rawMessage = bodyText;
    }
  }
  const fallback = rawMessage || response.statusText || "不明なエラー";
  return sanitizeSecretFromText(fallback, extraSecrets);
}
export function formatSafeErrorMessage(err, extraSecrets) {
  const raw = err instanceof Error ? err.message : String(err);
  return sanitizeSecretFromText(raw, extraSecrets);
}
export function validateGitHubCredentials(repoConfig, token) {
  const owner = repoConfig.owner.trim();
  const repo = repoConfig.repo.trim();
  if (!owner || !repo) {
    return {
      ok: false,
      message: "リポジトリの owner / repo が設定されていません",
    };
  }
  if (!isValidGitHubOwner(owner)) {
    return {
      ok: false,
      message:
        "リポジトリの owner 形式が不正です（英数字とハイフンのみ指定可能）",
    };
  }
  if (!isValidGitHubRepo(repo)) {
    return {
      ok: false,
      message:
        "リポジトリの repo 形式が不正です（パストラバーサルや不正文字は使用できません）",
    };
  }
  const branch = repoConfig.branch?.trim();
  if (branch && !isValidGitBranchName(branch)) {
    return {
      ok: false,
      message: "リポジトリの branch 名に不正な文字が含まれています",
    };
  }
  const cleanToken = token.trim();
  if (!cleanToken) {
    return {
      ok: false,
      message: "先に GitHub トークンを保存してください",
    };
  }
  return { ok: true, owner, repo, cleanToken };
}
